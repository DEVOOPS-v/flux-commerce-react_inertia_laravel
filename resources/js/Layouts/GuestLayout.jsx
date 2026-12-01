import React, {
    useState,
    useEffect,
    createContext,
    useRef,
    useCallback,
} from "react";
import { Link, usePage, router } from "@inertiajs/react";
import WelcomeUserModal from "@/Components/UI/WelcomeUserModal";
import { Search, Package, UserCircle, Heart, ShoppingBag, Menu, X } from "lucide-react";
import axios from "axios";
import toast, { Toaster } from "react-hot-toast";
import AOS from "aos";
import "aos/dist/aos.css";
import { readGuestData } from "@/utils/guestStorage";

export const CartContext = createContext();

export default function GuestLayout({ children }) {
    const { props: page, url } = usePage();
    const flash = page.flash || {};
    const user = page.auth?.user || null;
    const [scrolled, setScrolled] = useState(false);
    const [intro, setIntro] = useState(true);
    const [isWelcomeModalOpen, setIsWelcomeModalOpen] = useState(false);
    const [cartCount, setCartCount] = useState(0);
    const [favCount, setFavCount] = useState(0);
    const [recentOrders, setRecentOrders] = useState([]);
    const [showOrdersDropdown, setShowOrdersDropdown] = useState(false);
    const [accountOpen, setAccountOpen] = useState(false);
    const [mobileOpen, setMobileOpen] = useState(false);
    const [searchOpen, setSearchOpen] = useState(false);
    const [search, setSearch] = useState('');
    const [isMerging, setIsMerging] = useState(false);
    const mergedUser = useRef(null);

    useEffect(() => {
        const controller = new AbortController();
        if (user?.email_verified_at) {
            axios.get(route('orders.recent'), { signal: controller.signal })
                .then(({ data }) => setRecentOrders(data)).catch(() => {});
        } else setRecentOrders([]);
        return () => controller.abort();
    }, [user?.id, user?.email_verified_at, page.auth_cart]);

    const updateCounts = useCallback(() => {
        if (user) {
            setCartCount((page.auth_cart || []).reduce((sum, item) => sum + Number(item.quantity), 0));
            setFavCount((page.auth_favorites || []).length);
        } else {
            setCartCount(Object.values(readGuestData('guest_cart', {})).reduce((sum, qty) => sum + Number(qty), 0));
            setFavCount(readGuestData('guest_fav', []).length);
        }
    }, [user?.id, page.auth_cart, page.auth_favorites]);

    useEffect(() => {
        updateCounts();
        window.addEventListener('storage', updateCounts);
        return () => window.removeEventListener('storage', updateCounts);
    }, [updateCounts]);

    useEffect(() => {
        if (!user?.email_verified_at || mergedUser.current === user.id) return;
        mergedUser.current = user.id;
        const cart = readGuestData('guest_cart', {});
        const favorites = readGuestData('guest_fav', []);
        if (!Object.keys(cart).length && !favorites.length) return;
        let active = true;
        setIsMerging(true);
        (async () => {
            try {
                if (Object.keys(cart).length) {
                    await axios.post(route('cart.merge'), { items: Object.entries(cart).map(([product_id, quantity]) => ({ product_id, quantity })) });
                    sessionStorage.removeItem('guest_cart');
                }
                if (favorites.length) {
                    await axios.post(route('favorites.merge'), { product_ids: favorites });
                    sessionStorage.removeItem('guest_fav');
                }
                router.reload({ only: ['auth_cart', 'auth_favorites'] });
            } catch {
                toast.error('Could not sync your saved items. Please check product availability.');
            } finally {
                if (active) setIsMerging(false);
            }
        })();
        return () => { active = false; };
    }, [user?.id, user?.email_verified_at]);

    const mutate = (method, name, data, message) => new Promise((resolve, reject) => {
        const options = {
            preserveScroll: true,
            onSuccess: () => { toast.success(message); resolve(); },
            onError: (errors) => {
                const message = Object.values(errors)[0] || 'Please try again.';
                toast.error(message);
                reject(new Error(message));
            },
            onCancel: () => reject(new Error('Request cancelled')),
        };
        if (method === 'delete') router.delete(route(name), { ...options, data });
        else router.post(route(name), data, options);
    });

    const addToCart = (product, quantity = 1) => {
        if (isMerging) return Promise.reject(new Error('Please wait for your saved items to sync.'));
        if (user) return mutate('post', 'cart.add', { product_id: product.id, quantity }, `${product.name} added to cart!`);
        const cart = readGuestData('guest_cart', {});
        cart[product.id] = Math.min(100, Number(cart[product.id] || 0) + quantity);
        sessionStorage.setItem('guest_cart', JSON.stringify(cart));
        window.dispatchEvent(new Event('storage'));
        toast.success(`${product.name} added to cart!`);
        return Promise.resolve();
    };

    const addToFav = (product) => {
        if (isMerging) return Promise.reject(new Error('Please wait for your saved items to sync.'));
        if (user) return mutate('post', 'favorites.add', { product_id: product.id }, `${product.name} added to favorites!`);
        const favorites = readGuestData('guest_fav', []);
        if (!favorites.includes(product.id)) {
            sessionStorage.setItem('guest_fav', JSON.stringify([...favorites, product.id]));
            window.dispatchEvent(new Event('storage'));
            toast.success(`${product.name} added to favorites!`);
        } else toast(`${product.name} is already in your wishlist.`);
        return Promise.resolve();
    };

    const removeFromFav = (product) => {
        if (isMerging) return Promise.reject(new Error('Please wait for your saved items to sync.'));
        if (user) return mutate('delete', 'favorites.remove', { product_id: product.id }, `${product.name} removed from favorites!`);
        const favorites = readGuestData('guest_fav', []).filter(id => id !== product.id);
        sessionStorage.setItem('guest_fav', JSON.stringify(favorites));
        window.dispatchEvent(new Event('storage'));
        return Promise.resolve();
    };

    useEffect(() => {
        AOS.init({ duration: 1000, once: true, easing: 'ease-out-cubic', disable: () => window.matchMedia('(prefers-reduced-motion: reduce)').matches });
        const timer = setTimeout(() => setIntro(false), 100);
        const handleScroll = () => setScrolled(window.scrollY > 80);
        handleScroll();
        window.addEventListener('scroll', handleScroll, { passive: true });
        return () => { clearTimeout(timer); window.removeEventListener('scroll', handleScroll); };
    }, []);

    useEffect(() => { if (flash.new_user && user) setIsWelcomeModalOpen(true); }, [flash.new_user]);
    useEffect(() => {
        setAccountOpen(false); setMobileOpen(false); setSearchOpen(false); setShowOrdersDropdown(false);
        AOS.refresh();
    }, [url]);

    // ========== NAVIGATION ITEMS ==========
    const navItems = [
        { name: "Home", href: "/" },
        { name: "Shop", href: "/shop", routeName: "shop.*" },
        { name: "Cart", href: "/cart", routeName: "cart.*" },
        { name: "About", href: "/about", routeName: "about" },
    ];

    const isActive = (path, routeName = null) => {
        if (routeName && typeof route !== "undefined")
            return route().current(routeName);
        if (!url || typeof url !== "string") return false;
        const currentPath = url.split("?")[0];
        if (path === "/") return currentPath === "/";
        return currentPath === path || currentPath.startsWith(`${path}/`);
    };

    useEffect(() => {
        const close = event => {
            if (event.type === 'keydown' && event.key !== 'Escape') return;
            if (event.type === 'keydown' || !event.target.closest('.orders-dropdown')) {
                setAccountOpen(false); setShowOrdersDropdown(false);
            }
            if (event.type === 'keydown') {
                if (document.activeElement?.closest('#account-menu')) document.querySelector('[aria-controls="account-menu"]')?.focus();
                if (document.activeElement?.closest('#mobile-navigation')) document.querySelector('[aria-controls="mobile-navigation"]')?.focus();
                setMobileOpen(false); setSearchOpen(false);
            }
        };
        document.addEventListener('click', close);
        document.addEventListener('keydown', close);
        return () => { document.removeEventListener('click', close); document.removeEventListener('keydown', close); };
    }, []);

    return (
        <CartContext.Provider
            value={{
                cartCount,
                setCartCount,
                favCount,
                setFavCount,
                addToCart,
                addToFav,
                removeFromFav,
                isMerging,
            }}
        >
            <div className="min-h-screen bg-white font-poppins flex flex-col">
                <Toaster position="bottom-right" reverseOrder={false} />

                <WelcomeUserModal
                    isOpen={isWelcomeModalOpen}
                    onClose={() => setIsWelcomeModalOpen(false)}
                    userName={user?.name || "Member"}
                />

                <nav
                    className={`fixed top-0 left-0 w-full z-50 transition-all duration-500 ease-in-out bg-white/90 backdrop-blur-md px-4 sm:px-8 xl:px-28 border-b border-gray-100
            ${intro ? "opacity-0 -translate-y-4" : "translate-y-0 opacity-100"}
            ${scrolled ? "shadow-lg py-5 lg:py-[50px]" : "py-5 lg:py-[55px]"}`}
                >
                    <div className="flex justify-between items-center w-full">
                        <div className="text-2xl font-bold tracking-tight text-pink-600 select-none">
                            <Link href="/">FLUX</Link>
                        </div>

                        <ul className="hidden lg:flex space-x-10 text-gray-800 font-medium tracking-wide uppercase text-sm">
                            {navItems.map((item) => (
                                <li key={item.name}>
                                    <Link
                                        href={item.href}
                                        className={`transition-colors hover:text-pink-600 ${
                                            isActive(item.href, item.routeName)
                                                ? "text-pink-600 font-semibold underline underline-offset-8 decoration-2"
                                                : ""
                                        }`}
                                    >
                                        {item.name}
                                    </Link>
                                </li>
                            ))}
                        </ul>

                        <div className="flex items-center gap-3 sm:gap-6 text-gray-700">
                            <button type="button" aria-label="Search products" aria-expanded={searchOpen} aria-controls="store-search" onClick={() => setSearchOpen(!searchOpen)} className="hover:text-pink-600 transition duration-200">
                                <Search className="w-5 h-5" />
                            </button>

                            <Link
                                href="/favorites"
                                aria-label={`Wishlist, ${favCount} items`}
                                className={`relative hover:text-pink-600 transition duration-200 ${
                                    isActive("/favorites")
                                        ? "text-pink-600"
                                        : ""
                                }`}
                            >
                                <Heart className="w-5 h-5" />
                                {favCount > 0 && (
                                    <span className="absolute -top-2 -right-2 bg-pink-600 text-white text-[10px] px-1.5 py-0.5 rounded-full font-bold leading-none">
                                        {favCount}
                                    </span>
                                )}
                            </Link>

                            <Link
                                href="/cart"
                                aria-label={`Shopping bag, ${cartCount} items`}
                                className={`relative hover:text-pink-600 transition duration-200 ${
                                    isActive("/cart", "cart.*")
                                        ? "text-pink-600"
                                        : ""
                                }`}
                            >
                                <ShoppingBag className="w-5 h-5" />
                                {cartCount > 0 && (
                                    <span className="absolute -top-2 -right-2 bg-pink-600 text-white text-[10px] px-1.5 py-0.5 rounded-full font-bold leading-none">
                                        {cartCount}
                                    </span>
                                )}
                            </Link>

                            {user ? (
                                <div className="flex items-center space-x-5">
                                    <div className="relative group orders-dropdown" onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) { setAccountOpen(false); setShowOrdersDropdown(false); } }}>
                                        <button type="button" aria-label="Account menu" aria-expanded={accountOpen} aria-controls="account-menu" onClick={() => setAccountOpen(!accountOpen)} className="hover:text-pink-600 transition duration-200 flex items-center gap-1">
                                            <UserCircle className="w-6 h-6" />
                                        </button>
                                        <div id="account-menu" hidden={!accountOpen} className="absolute right-0 mt-2 w-64 max-w-[calc(100vw-2rem)] max-h-[70dvh] overflow-y-auto bg-white shadow-lg rounded-md transition-opacity duration-200 z-50">
                                            <Link
                                                href={user.roles?.includes("admin") ? route("admin.dashboard") : route("dashboard")}
                                                className="block px-4 py-2 text-gray-700 hover:bg-pink-50"
                                            >
                                                Dashboard
                                            </Link>

                                            <Link href={route("profile.edit")} className="block px-4 py-2 text-gray-700 hover:bg-pink-50">Profile</Link>
                                            <div className="relative">
                                                <button
                                                    aria-expanded={showOrdersDropdown}
                                                    aria-controls="recent-orders"
                                                    onClick={() =>
                                                        setShowOrdersDropdown(
                                                            !showOrdersDropdown,
                                                        )
                                                    }
                                                    className="block w-full text-left px-4 py-2 text-gray-700 hover:bg-pink-50 flex justify-between items-center"
                                                >
                                                    My Orders
                                                    <svg
                                                        className={`w-4 h-4 transition-transform ${
                                                            showOrdersDropdown
                                                                ? "rotate-180"
                                                                : ""
                                                        }`}
                                                        fill="none"
                                                        stroke="currentColor"
                                                        viewBox="0 0 24 24"
                                                    >
                                                        <path
                                                            strokeLinecap="round"
                                                            strokeLinejoin="round"
                                                            strokeWidth="2"
                                                            d="M19 9l-7 7-7-7"
                                                        />
                                                    </svg>
                                                </button>

                                                {showOrdersDropdown && (
                                                    <div id="recent-orders" className="bg-white border border-gray-100 rounded-md shadow-sm mt-1 max-h-80 overflow-y-auto">
                                                        {recentOrders.length ===
                                                        0 ? (
                                                            <p className="px-4 py-2 text-sm text-gray-500">
                                                                No recent orders
                                                            </p>
                                                        ) : (
                                                            recentOrders.map(
                                                                (order) => (
                                                                    <Link
                                                                        key={
                                                                            order.id
                                                                        }
                                                                        href={route(
                                                                            "orders.show",
                                                                            order.id,
                                                                        )}
                                                                        className="block px-4 py-2 hover:bg-pink-50 border-b border-gray-100 last:border-b-0"
                                                                    >
                                                                        <div className="flex justify-between items-center">
                                                                            <div>
                                                                                <p className="text-sm font-medium text-gray-800">
                                                                                    #
                                                                                    {
                                                                                        order.order_number
                                                                                    }
                                                                                </p>
                                                                                <p className="text-xs text-gray-500">
                                                                                    {new Date(
                                                                                        order.created_at,
                                                                                    ).toLocaleDateString()}
                                                                                </p>
                                                                            </div>
                                                                            <div>
                                                                                <span
                                                                                    className={`text-xs px-2 py-1 rounded-full
                                          ${
                                              order.status === "pending"
                                                  ? "bg-yellow-100 text-yellow-800"
                                                  : ""
                                          }
                                          ${
                                              order.status === "paid"
                                                  ? "bg-blue-100 text-blue-800"
                                                  : ""
                                          }
                                          ${
                                              order.status === "shipped"
                                                  ? "bg-purple-100 text-purple-800"
                                                  : ""
                                          }
                                          ${
                                              order.status === "completed"
                                                  ? "bg-green-100 text-green-800"
                                                  : ""
                                          }
                                        `}
                                                                                >
                                                                                    {order.status.toUpperCase()}
                                                                                </span>
                                                                            </div>
                                                                        </div>
                                                                        <p className="text-xs text-gray-500 mt-1">
                                                                            Total:
                                                                            ₱
                                                                            {Number(order.total).toFixed(
                                                                                2,
                                                                            )}
                                                                        </p>
                                                                    </Link>
                                                                ),
                                                            )
                                                        )}
                                                        <Link
                                                            href={route(
                                                                "orders.index",
                                                            )}
                                                            className="block px-4 py-2 text-center text-sm text-pink-600 hover:bg-pink-50 font-medium"
                                                        >
                                                            View all orders
                                                        </Link>
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    </div>

                                    <Link
                                        href={route("logout")}
                                        method="post"
                                        as="button"
                                        className="hidden sm:flex group items-center gap-2 text-[11px] font-black uppercase tracking-[0.15em] text-slate-400 hover:text-pink-600 transition-all duration-300 ease-out"
                                    >
                                        <span className="h-px w-4 bg-slate-200 group-hover:bg-pink-600 transition-all duration-300"></span>
                                        Sign Out
                                    </Link>
                                </div>
                            ) : (
                                <div className="flex items-center gap-3 sm:gap-5">
                                    <Link
                                        href={route("login", { redirect: url })}
                                        className={`text-xs font-bold uppercase tracking-widest hover:text-pink-600 transition duration-200 ${
                                            isActive("/login")
                                                ? "text-pink-600"
                                                : ""
                                        }`}
                                    >
                                        Log In
                                    </Link>
                                    <Link
                                        href={route("register", { redirect: url })}
                                        className="hidden sm:inline-block bg-pink-600 text-white text-[10px] font-black px-3 sm:px-5 py-2.5 rounded-full hover:bg-black transition duration-300 uppercase tracking-tighter shadow-md shadow-pink-100"
                                    >
                                        Sign Up
                                    </Link>
                                </div>
                            )}
                            <button type="button" aria-label={mobileOpen ? 'Close navigation' : 'Open navigation'} aria-expanded={mobileOpen} aria-controls="mobile-navigation" onClick={() => setMobileOpen(!mobileOpen)} className="lg:hidden p-1 hover:text-pink-600">
                                {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
                            </button>
                        </div>
                    </div>
                    {mobileOpen && <div id="mobile-navigation" className="lg:hidden border-t border-gray-100 mt-5 pt-5 flex flex-wrap gap-x-6 gap-y-4 text-sm uppercase font-medium">
                        {navItems.map(item => <Link key={item.name} href={item.href} className={isActive(item.href, item.routeName) ? 'text-pink-600' : 'text-gray-800 hover:text-pink-600'} aria-current={isActive(item.href, item.routeName) ? 'page' : undefined}>{item.name}</Link>)}
                        {user && <Link href={route('logout')} method="post" as="button" className="text-gray-500">Sign Out</Link>}
                    </div>}
                    {searchOpen && <form id="store-search" role="search" onSubmit={event => { event.preventDefault(); router.get(route('shop.index'), { search: search.trim() }); }} className="flex gap-3 border-t border-gray-100 mt-5 pt-5">
                        <input autoFocus aria-label="Search products" type="search" value={search} onChange={event => setSearch(event.target.value)} className="min-w-0 flex-1 border-gray-200 focus:border-pink-600 focus:ring-pink-600" placeholder="FIND YOUR FLUX..." />
                        <button type="submit" className="bg-slate-950 text-white px-4 text-xs font-bold uppercase hover:bg-pink-600">Search</button>
                    </form>}
                </nav>

                <main className="flex-grow min-w-0 pt-20 lg:pt-10">{children}</main>
                <footer className="bg-gray-50 border-t border-gray-200 mt-16 text-gray-700 font-poppins">
                    <div className="container mx-auto px-4 sm:px-6 lg:px-24 xl:px-32 py-12 md:py-16">
                        <div className="grid grid-cols-1 gap-12 sm:grid-cols-2 md:grid-cols-5 md:gap-8 lg:gap-16 xl:gap-20">
                            <div className="space-y-4 col-span-full sm:col-span-1 md:col-span-1">
                                <div className="mb-4 text-3xl font-extrabold text-pink-600 tracking-wider uppercase">
                                    FLUX
                                </div>
                                <p className="text-sm">
                                    123 Beach Avenue, Flux City, CA 00000
                                </p>
                                <p className="text-sm">contact@flux.com</p>
                                <p className="text-sm">+1 000-000-0000</p>
                            </div>

                            <div>
                                <h4 className="font-bold text-base text-pink-600 mb-4 uppercase">
                                    Company
                                </h4>
                                <ul className="space-y-3 text-sm">
                                    <li>
                                        <a
                                            href="/about"
                                            className="hover:text-pink-600 transition duration-200"
                                        >
                                            About Us
                                        </a>
                                    </li>
                                    <li>
                                        <a
                                            href="#"
                                            className="hover:text-pink-600 transition duration-200"
                                        >
                                            Careers
                                        </a>
                                    </li>
                                    <li>
                                        <a
                                            href="#"
                                            className="hover:text-pink-600 transition duration-200"
                                        >
                                            Affiliates
                                        </a>
                                    </li>
                                    <li>
                                        <a
                                            href="#"
                                            className="hover:text-pink-600 transition duration-200"
                                        >
                                            Blog
                                        </a>
                                    </li>
                                </ul>
                            </div>

                            <div>
                                <h4 className="font-bold text-base text-pink-600 mb-4 uppercase">
                                    Shop
                                </h4>
                                <ul className="space-y-3 text-sm">
                                    <li>
                                        <a
                                            href="#"
                                            className="hover:text-pink-600 transition duration-200"
                                        >
                                            New Arrivals
                                        </a>
                                    </li>
                                    <li>
                                        <a
                                            href="#"
                                            className="hover:text-pink-600 transition duration-200"
                                        >
                                            Accessories
                                        </a>
                                    </li>
                                    <li>
                                        <a
                                            href="#"
                                            className="hover:text-pink-600 transition duration-200"
                                        >
                                            Men
                                        </a>
                                    </li>
                                    <li>
                                        <a
                                            href="#"
                                            className="hover:text-pink-600 transition duration-200"
                                        >
                                            Women
                                        </a>
                                    </li>
                                </ul>
                            </div>

                            <div>
                                <h4 className="font-bold text-base text-pink-600 mb-4 uppercase">
                                    Help
                                </h4>
                                <ul className="space-y-3 text-sm">
                                    <li>
                                        <a
                                            href="#"
                                            className="hover:text-pink-600 transition duration-200"
                                        >
                                            Customer Service
                                        </a>
                                    </li>
                                    <li>
                                        <a
                                            href="#"
                                            className="hover:text-pink-600 transition duration-200"
                                        >
                                            My Account
                                        </a>
                                    </li>
                                    <li>
                                        <a
                                            href="#"
                                            className="hover:text-pink-600 transition duration-200"
                                        >
                                            Legal & Privacy
                                        </a>
                                    </li>
                                </ul>
                            </div>

                            <div>
                                <h4 className="font-bold text-base text-pink-600 mb-4 uppercase">
                                    Categories
                                </h4>
                                <ul className="space-y-3 text-sm">
                                    <li>
                                        <a
                                            href={route("shop.index", { category: "T-Shirts & Tops" })}
                                            className="hover:text-pink-600 transition duration-200"
                                        >
                                            Shirts
                                        </a>
                                    </li>
                                    <li>
                                        <a
                                            href={route("shop.index", { category: "Jeans" })}
                                            className="hover:text-pink-600 transition duration-200"
                                        >
                                            Jeans
                                        </a>
                                    </li>
                                    <li>
                                        <a
                                            href={route("shop.index", { category: "Shoes" })}
                                            className="hover:text-pink-600 transition duration-200"
                                        >
                                            Shoes
                                        </a>
                                    </li>
                                    <li>
                                        <a
                                            href={route("shop.index", { category: "Bags" })}
                                            className="hover:text-pink-600 transition duration-200"
                                        >
                                            Bags
                                        </a>
                                    </li>
                                </ul>
                            </div>
                        </div>
                    </div>

                    <div className="border-t border-gray-200 py-4 bg-gray-100/50">
                        <div className="container mx-auto px-4 sm:px-6 lg:px-24 xl:px-32 flex flex-col sm:flex-row gap-3 justify-between items-center text-center text-sm text-gray-600">
                            <p>&copy; {new Date().getFullYear()} FLUX</p>
                            <div className="space-x-4">
                                <a
                                    href="#"
                                    className="hover:text-pink-600 transition duration-200"
                                >
                                    Privacy Policy
                                </a>
                                <span className="text-gray-400">|</span>
                                <a
                                    href="#"
                                    className="hover:text-pink-600 transition duration-200"
                                >
                                    Terms & Conditions
                                </a>
                            </div>
                        </div>
                    </div>
                </footer>
            </div>
        </CartContext.Provider>
    );
}
