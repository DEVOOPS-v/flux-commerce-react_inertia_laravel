import React, { useState } from "react";
import { Link, usePage } from "@inertiajs/react";
import {
    LayoutDashboard,
    Package,
    ShoppingCart,
    Store,
    UserRound,
    LogOut,
    ChevronsUpDown,
    Search,
    Bell,
    Command,
} from "lucide-react";
import {
    SidebarProvider,
    Sidebar,
    SidebarHeader,
    SidebarContent,
    SidebarFooter,
    SidebarGroup,
    SidebarGroupLabel,
    SidebarMenu,
    SidebarMenuItem,
    SidebarMenuButton,
    SidebarInset,
    SidebarTrigger,
    SidebarRail,
} from "@/Components/shadcn/sidebar";
import {
    DropdownMenu,
    DropdownMenuTrigger,
    DropdownMenuContent,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuItem,
} from "@/Components/shadcn/dropdown-menu";
import { Avatar, AvatarFallback } from "@/Components/shadcn/avatar";
import { Input } from "@/Components/shadcn/input";
import { Button } from "@/Components/shadcn/button";
import { Separator } from "@/Components/shadcn/separator";

export default function AdminLayout({ children }) {
    const { props, url } = usePage();
    const user = props.auth.user;
    const [search, setSearch] = useState("");
    const navigation = [
        {
            title: "General",
            items: [
                {
                    name: "Dashboard",
                    href: route("admin.dashboard"),
                    icon: LayoutDashboard,
                    permission: "view dashboard",
                    path: "/admin/dashboard",
                },
                {
                    name: "Products",
                    href: route("admin.products.index"),
                    icon: Package,
                    permission: "view products",
                    path: "/admin/products",
                },
                {
                    name: "Orders",
                    href: route("admin.orders.index"),
                    icon: ShoppingCart,
                    permission: "manage orders",
                    path: "/admin/orders",
                },
            ],
        },
        {
            title: "Store",
            items: [
                {
                    name: "View storefront",
                    href: route("shop.index"),
                    icon: Store,
                },
            ],
        },
        {
            title: "Account",
            items: [
                {
                    name: "Profile & security",
                    href: route("profile.edit"),
                    icon: UserRound,
                },
            ],
        },
    ].map((group) => ({
        ...group,
        items: group.items.filter(
            (item) => !item.permission || user.can?.[item.permission],
        ),
    }));
    const matches = navigation
        .flatMap((group) => group.items)
        .filter((item) =>
            item.name.toLowerCase().includes(search.toLowerCase()),
        );
    const active = navigation
        .flatMap((group) => group.items)
        .find((item) => item.path && url.split("?")[0].startsWith(item.path));
    const initials = user.name
        .split(" ")
        .map((word) => word[0])
        .slice(0, 2)
        .join("")
        .toUpperCase();
    return (
        <SidebarProvider
            className="admin-dashboard bg-white font-sans text-slate-950"
            style={{ "--sidebar-width": "14rem" }}
        >
            <Sidebar collapsible="icon" className="border-r border-slate-200">
                <SidebarHeader className="p-3">
                    <SidebarMenu>
                        <SidebarMenuItem>
                            <SidebarMenuButton
                                asChild
                                size="lg"
                                className="hover:bg-transparent"
                            >
                                <Link href={route("admin.dashboard")}>
                                    <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-slate-950 text-white">
                                        <Command className="size-4" />
                                    </div>
                                    <div className="grid flex-1 text-left text-sm leading-tight">
                                        <span className="font-semibold">
                                            FLUX Admin
                                        </span>
                                        <span className="text-xs text-muted-foreground">
                                            Store workspace
                                        </span>
                                    </div>
                                    <ChevronsUpDown className="ml-auto size-4 text-muted-foreground" />
                                </Link>
                            </SidebarMenuButton>
                        </SidebarMenuItem>
                    </SidebarMenu>
                </SidebarHeader>
                <SidebarContent>
                    {navigation.map((group) => (
                        <SidebarGroup key={group.title}>
                            <SidebarGroupLabel>{group.title}</SidebarGroupLabel>
                            <SidebarMenu>
                                {group.items.map((item) => (
                                    <SidebarMenuItem key={item.name}>
                                        <SidebarMenuButton
                                            asChild
                                            tooltip={item.name}
                                            isActive={Boolean(
                                                item.path &&
                                                url
                                                    .split("?")[0]
                                                    .startsWith(item.path),
                                            )}
                                            className="data-[active=true]:bg-slate-200/70 data-[active=true]:font-medium"
                                        >
                                            <Link href={item.href}>
                                                <item.icon />
                                                <span>{item.name}</span>
                                            </Link>
                                        </SidebarMenuButton>
                                    </SidebarMenuItem>
                                ))}
                            </SidebarMenu>
                        </SidebarGroup>
                    ))}
                </SidebarContent>
                <SidebarFooter className="p-3">
                    <SidebarMenu>
                        <SidebarMenuItem>
                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <SidebarMenuButton
                                        size="lg"
                                        className="data-[state=open]:bg-sidebar-accent"
                                    >
                                        <Avatar className="size-8 rounded-lg">
                                            <AvatarFallback className="rounded-lg bg-slate-200 text-xs">
                                                {initials}
                                            </AvatarFallback>
                                        </Avatar>
                                        <div className="grid flex-1 text-left leading-tight">
                                            <span className="truncate text-sm font-medium">
                                                {user.name}
                                            </span>
                                            <span className="truncate text-xs text-muted-foreground">
                                                {user.email}
                                            </span>
                                        </div>
                                        <ChevronsUpDown className="ml-auto size-4" />
                                    </SidebarMenuButton>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent
                                    align="end"
                                    side="top"
                                    className="w-56"
                                >
                                    <DropdownMenuLabel>
                                        My account
                                    </DropdownMenuLabel>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem asChild>
                                        <Link href={route("profile.edit")}>
                                            <UserRound className="mr-2 size-4" />
                                            Profile & security
                                        </Link>
                                    </DropdownMenuItem>
                                    <DropdownMenuItem asChild>
                                        <Link
                                            href={route("logout")}
                                            method="post"
                                            as="button"
                                            className="w-full"
                                        >
                                            <LogOut className="mr-2 size-4" />
                                            Sign out
                                        </Link>
                                    </DropdownMenuItem>
                                </DropdownMenuContent>
                            </DropdownMenu>
                        </SidebarMenuItem>
                    </SidebarMenu>
                </SidebarFooter>
                <SidebarRail />
            </Sidebar>
            <SidebarInset className="min-w-0 bg-white">
                <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-3 border-b bg-white/95 px-4 backdrop-blur sm:px-6">
                    <SidebarTrigger />
                    <Separator orientation="vertical" className="h-4" />
                    <span className="hidden text-xs text-muted-foreground lg:inline">
                        {active?.name || "Administration"}
                    </span>
                    <div className="relative w-full max-w-xs">
                        <Search className="pointer-events-none absolute left-2.5 top-2.5 size-3.5 text-muted-foreground" />
                        <Input
                            aria-label="Search admin pages"
                            placeholder="Search pages..."
                            value={search}
                            onChange={(event) => setSearch(event.target.value)}
                            onKeyDown={(event) => {
                                if (event.key === "Escape") setSearch("");
                            }}
                            className="h-8 pl-8 text-xs shadow-none"
                        />
                        {search && (
                            <div className="absolute inset-x-0 top-10 rounded-md border bg-white p-1 shadow-md">
                                {matches.length ? (
                                    matches.map((item) => (
                                        <Button
                                            key={item.name}
                                            asChild
                                            variant="ghost"
                                            className="h-8 w-full justify-start text-xs"
                                        >
                                            <Link
                                                href={item.href}
                                                onClick={() => setSearch("")}
                                            >
                                                {item.name}
                                            </Link>
                                        </Button>
                                    ))
                                ) : (
                                    <p className="p-3 text-xs text-muted-foreground">
                                        No pages found.
                                    </p>
                                )}
                            </div>
                        )}
                    </div>
                    <div className="ml-auto flex items-center gap-2">
                        {user.can?.["manage orders"] && (
                            <Button asChild variant="ghost" size="icon">
                                <Link
                                    href={route("admin.orders.index")}
                                    aria-label="View orders"
                                >
                                    <Bell className="size-4" />
                                </Link>
                            </Button>
                        )}
                        <Avatar className="size-7">
                            <AvatarFallback className="bg-slate-950 text-[10px] text-white">
                                {initials}
                            </AvatarFallback>
                        </Avatar>
                    </div>
                </header>
                <main className="min-w-0 flex-1 p-4 sm:p-6">{children}</main>
            </SidebarInset>
        </SidebarProvider>
    );
}
