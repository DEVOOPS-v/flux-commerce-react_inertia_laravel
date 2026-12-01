import React from 'react';
import { Head, router } from '@inertiajs/react';
import GuestLayout from '@/Layouts/GuestLayout';
import ProductCard from '@/Components/Shop/ProductCard';
import ShopSidebar from '@/Components/Shop/ShopSidebar';

export default function Index({ products, filters = {}, categories, colors, sizes, auth }) {
    return (
        <GuestLayout auth={auth}>
            <Head title="Catalog | FLUX" />

            <div className="max-w-[1440px] mx-auto px-6 md:px-12 lg:px-16 py-20 md:py-32 mt-6 md:mt-10">

                {/* Header */}
                <div className="flex flex-col md:flex-row justify-between items-start md:items-end mb-12 md:mb-20 border-b border-slate-100 pb-12 gap-8">
                    <div className="space-y-4">
                        <span className="text-pink-600 text-[10px] font-black uppercase tracking-[0.6em]" data-aos="fade-right">
                            Collection 2026
                        </span>
                        <h1 className="text-6xl md:text-8xl font-black uppercase tracking-tighter text-slate-900 leading-[0.8]" data-aos="fade-up">
                            Flux <br /> Shop
                        </h1>
                    </div>

                    <div className="w-full md:w-auto">
                        <select
                            aria-label="Sort products"
                            // Fix: Fallback to "" prevents the "Invalid value for prop value" React warning
                            value={filters.sort === "latest" ? "" : String(filters.sort || "")}
                            onChange={(e) => router.get(route('shop.index'), { ...filters, sort: e.target.value || undefined }, { preserveState: true, preserveScroll: true })}
                            className="w-full md:w-auto border-0 border-b-2 border-slate-900 text-[11px] font-black uppercase tracking-widest focus:ring-0 cursor-pointer pb-2 bg-transparent transition-all"
                        >
                            <option value="">Newest Arrivals</option>
                            <option value="price_asc">Price: Low-High</option>
                            <option value="price_desc">Price: High-Low</option>
                            <option value="oldest">Oldest Arrivals</option>
                        </select>
                    </div>
                </div>

                {/* Main Content */}
                <div className="flex flex-col lg:flex-row gap-10 lg:gap-24 items-start">

                    {/* Sidebar */}
                    <aside className="w-full lg:w-64 shrink-0 lg:sticky lg:top-40 z-10 lg:max-h-[calc(100dvh-11rem)] lg:overflow-y-auto lg:overscroll-contain lg:pr-2 lg:pb-2">
                        <ShopSidebar filters={filters} categories={categories} colors={colors} sizes={sizes} />
                    </aside>

                    {/* Products Grid */}
                    <section aria-label="Products" className="w-full flex-grow min-w-0">
                        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-x-6 xl:gap-x-8 gap-y-12 md:gap-y-20">
                            {products?.data?.map((product, index) => (
                                <ProductCard
                                    key={product.id}
                                    product={product}
                                    auth={auth}
                                    delay={index * 50}
                                />
                            ))}
                        </div>

                        {!products?.data?.length && <p role="status" className="py-20 text-center text-slate-400 uppercase tracking-widest font-bold text-sm">No products match your filters.</p>}
                        {/* Pagination */}
                        <nav aria-label="Product pagination" className="mt-16 md:mt-32 flex flex-wrap justify-start gap-2 sm:gap-3 pb-4">
                            {products?.meta?.links?.map((link, i) => (
                                <button
                                    type="button"
                                    disabled={!link.url}
                                    aria-current={link.active ? "page" : undefined}
                                    key={i}
                                    onClick={() => link.url && router.get(link.url)}
                                    className={`px-3 sm:px-5 py-3 text-[10px] font-black uppercase transition-all whitespace-nowrap
                                        disabled:opacity-40 disabled:hover:bg-transparent
                                        ${link.active
                                            ? 'bg-slate-950 text-white shadow-xl scale-105'
                                            : 'text-slate-400 hover:text-slate-950 hover:bg-slate-50'}`}
                                    dangerouslySetInnerHTML={{ __html: link.label }}
                                />
                            ))}
                        </nav>
                    </section>
                </div>
            </div>

        </GuestLayout>
    );
}
