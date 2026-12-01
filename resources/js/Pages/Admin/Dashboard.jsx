import React, { useState } from "react";
import { Head, Link, router, usePage } from "@inertiajs/react";
import {
    Download,
    ChevronDown,
    MoreHorizontal,
    ArrowUpRight,
    CircleHelp,
    Package,
    ShoppingBag,
    Users,
    PhilippinePeso,
} from "lucide-react";
import {
    AreaChart,
    Area,
    BarChart,
    Bar,
    XAxis,
    CartesianGrid,
    LineChart,
    Line,
} from "recharts";
import AdminLayout from "@/Layouts/AdminLayout";
import {
    Card,
    CardHeader,
    CardTitle,
    CardDescription,
    CardContent,
    CardFooter,
} from "@/Components/shadcn/card";
import { Button } from "@/Components/shadcn/button";
import { Badge } from "@/Components/shadcn/badge";
import { Input } from "@/Components/shadcn/input";
import { Checkbox } from "@/Components/shadcn/checkbox";
import { Avatar, AvatarFallback } from "@/Components/shadcn/avatar";
import {
    Tabs,
    TabsList,
    TabsTrigger,
    TabsContent,
} from "@/Components/shadcn/tabs";
import {
    Table,
    TableHeader,
    TableBody,
    TableHead,
    TableRow,
    TableCell,
} from "@/Components/shadcn/table";
import {
    ChartContainer,
    ChartTooltip,
    ChartTooltipContent,
} from "@/Components/shadcn/chart";
import {
    Select,
    SelectTrigger,
    SelectValue,
    SelectContent,
    SelectItem,
} from "@/Components/shadcn/select";
import {
    DropdownMenu,
    DropdownMenuTrigger,
    DropdownMenuContent,
    DropdownMenuCheckboxItem,
    DropdownMenuItem,
} from "@/Components/shadcn/dropdown-menu";

const money = (value) =>
    new Intl.NumberFormat("en-PH", {
        style: "currency",
        currency: "PHP",
        maximumFractionDigits: 2,
    }).format(Number(value) || 0);
const number = (value) => Number(value || 0).toLocaleString("en-PH");
const chartConfig = {
    revenue: { label: "Revenue", color: "#f4806b" },
    subtotal: { label: "Subtotal", color: "#38a89d" },
    orders: { label: "Orders", color: "#f4806b" },
    completed: { label: "Completed", color: "#23a493" },
};

export default function Dashboard({
    stats = [],
    chartData,
    activityData = [],
    recentCustomers = [],
    lowStockProducts = [],
    recentOrders = [],
    growth = {},
    storeHealth = {},
    filters = { months: 6 },
}) {
    const can = usePage().props.auth.user?.can || {};
    const [tab, setTab] = useState("overview");
    const [search, setSearch] = useState("");
    const [status, setStatus] = useState("all");
    const [selected, setSelected] = useState([]);
    const [columns, setColumns] = useState({
        customer: true,
        status: true,
        amount: true,
    });
    const [loading, setLoading] = useState(false);
    const stat = (name) => stats.find((item) => item.name === name)?.value || 0;
    const chartRows = chartData.labels.map((label, i) => ({
        month: label,
        revenue: Number(chartData.datasets[0].data[i]),
        subtotal: Number(activityData[i]?.subtotal || 0),
        orders: activityData[i]?.orders || 0,
        completed: activityData[i]?.completed || 0,
        customers: activityData[i]?.customers || 0,
    }));
    const orders = recentOrders.filter(
        (order) =>
            (status === "all" || order.status === status) &&
            `${order.order_number} ${order.user?.name || ""} ${order.user?.email || ""}`
                .toLowerCase()
                .includes(search.toLowerCase()),
    );
    const allSelected =
        orders.length > 0 &&
        orders.every((order) => selected.includes(order.id));
    const selectAll = (checked) =>
        setSelected(
            checked
                ? [
                      ...new Set([
                          ...selected,
                          ...orders.map((order) => order.id),
                      ]),
                  ]
                : selected.filter(
                      (id) => !orders.some((order) => order.id === id),
                  ),
        );
    const toggleOrder = (id, checked) =>
        setSelected((values) =>
            checked
                ? [...new Set([...values, id])]
                : values.filter((value) => value !== id),
        );
    const changePeriod = (months) =>
        router.get(
            route("admin.dashboard"),
            { months },
            {
                preserveState: true,
                preserveScroll: true,
                onStart: () => setLoading(true),
                onFinish: () => setLoading(false),
            },
        );
    const download = () => {
        const rows = [
            ["Month", "Revenue PHP", "Orders", "Completed"],
            ...chartRows.map((row) => [
                row.month,
                row.revenue,
                row.orders,
                row.completed,
            ]),
        ];
        const url = URL.createObjectURL(
            new Blob([rows.map((row) => row.join(",")).join("\r\n")], {
                type: "text/csv;charset=utf-8;",
            }),
        );
        const a = document.createElement("a");
        a.href = url;
        a.download = "flux-dashboard.csv";
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    };
    const metrics = [
        {
            label: "Total Customers",
            value: number(stat("Total Customers")),
            detail: `${number(storeHealth.verifiedCustomers)} verified accounts`,
            icon: Users,
            color: "#f4806b",
            link: can["manage orders"] ? route("admin.orders.index") : null,
        },
        {
            label: "Total Orders",
            value: number(stat("Total Orders")),
            detail: `${number(storeHealth.pendingOrders)} awaiting payment`,
            icon: ShoppingBag,
            color: "#23a493",
            link: can["manage orders"] ? route("admin.orders.index") : null,
        },
        {
            label: "Avg. Order Revenue",
            value: money(
                stat("Total Orders")
                    ? growth.total_sales /
                          Math.max(1, storeHealth.completedOrders || 0)
                    : 0,
            ),
            detail: "Per completed order",
            icon: PhilippinePeso,
            color: "#8b7cf6",
        },
        {
            label: "Total Revenue",
            value: money(growth.total_sales),
            detail: "Completed orders, all time",
            icon: PhilippinePeso,
            color: "#334155",
        },
    ];
    const revenuePanel = (
        <Card className="min-w-0 shadow-none">
            <CardHeader className="p-4 pb-1">
                <CardTitle className="text-sm font-semibold">
                    Sales Activity &middot; Monthly
                </CardTitle>
                <CardDescription className="text-xs">
                    Completed-order revenue and subtotal for the last{" "}
                    {filters.months} months
                </CardDescription>
            </CardHeader>
            <CardContent className="p-4 pt-2" aria-busy={loading}>
                <ChartContainer
                    config={chartConfig}
                    className="h-[240px] w-full aspect-auto"
                >
                    <AreaChart
                        data={chartRows}
                        accessibilityLayer
                        margin={{ left: 4, right: 4, top: 15 }}
                    >
                        <defs>
                            <linearGradient
                                id="revenue-fill"
                                x1="0"
                                y1="0"
                                x2="0"
                                y2="1"
                            >
                                <stop
                                    offset="0%"
                                    stopColor="#f4806b"
                                    stopOpacity={0.4}
                                />
                                <stop
                                    offset="100%"
                                    stopColor="#f4806b"
                                    stopOpacity={0.04}
                                />
                            </linearGradient>
                            <linearGradient
                                id="subtotal-fill"
                                x1="0"
                                y1="0"
                                x2="0"
                                y2="1"
                            >
                                <stop
                                    offset="0%"
                                    stopColor="#38a89d"
                                    stopOpacity={0.3}
                                />
                                <stop
                                    offset="100%"
                                    stopColor="#38a89d"
                                    stopOpacity={0.03}
                                />
                            </linearGradient>
                        </defs>
                        <CartesianGrid vertical={false} strokeDasharray="3 3" />
                        <XAxis
                            dataKey="month"
                            tickLine={false}
                            axisLine={false}
                            tickMargin={10}
                            tickFormatter={(value) => value.split(" ")[0]}
                            minTickGap={24}
                        />
                        <ChartTooltip content={<ChartTooltipContent />} />
                        <Area
                            isAnimationActive={false}
                            type="monotone"
                            dataKey="revenue"
                            stroke="#f4806b"
                            strokeWidth={1.5}
                            fill="url(#revenue-fill)"
                        />
                        <Area
                            isAnimationActive={false}
                            type="monotone"
                            dataKey="subtotal"
                            stroke="#38a89d"
                            strokeWidth={1.5}
                            fill="url(#subtotal-fill)"
                        />
                    </AreaChart>
                </ChartContainer>
            </CardContent>
        </Card>
    );
    const ordersPanel = (
        <Card className="min-w-0 shadow-none">
            <CardHeader className="p-4 pb-2">
                <CardTitle className="text-sm font-semibold">Orders</CardTitle>
                <CardDescription className="text-xs">
                    Manage the latest orders in your store.
                </CardDescription>
            </CardHeader>
            <CardContent className="p-4 pt-1">
                <div className="mb-3 flex flex-wrap gap-2">
                    <Input
                        aria-label="Filter orders"
                        placeholder="Filter customers or orders..."
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        className="h-8 max-w-xs text-xs shadow-none"
                    />
                    <div className="ml-auto flex gap-2">
                        <Select value={status} onValueChange={setStatus}>
                            <SelectTrigger
                                aria-label="Order status"
                                className="h-8 w-32 text-xs"
                            >
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                {[
                                    "all",
                                    "pending",
                                    "paid",
                                    "shipped",
                                    "completed",
                                ].map((value) => (
                                    <SelectItem key={value} value={value}>
                                        {value === "all"
                                            ? "All statuses"
                                            : value[0].toUpperCase() +
                                              value.slice(1)}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button
                                    variant="outline"
                                    size="sm"
                                    className="text-xs"
                                >
                                    Columns
                                    <ChevronDown className="size-3" />
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                                {Object.keys(columns).map((key) => (
                                    <DropdownMenuCheckboxItem
                                        key={key}
                                        checked={columns[key]}
                                        onCheckedChange={(value) =>
                                            setColumns({
                                                ...columns,
                                                [key]: value,
                                            })
                                        }
                                        className="capitalize"
                                    >
                                        {key}
                                    </DropdownMenuCheckboxItem>
                                ))}
                            </DropdownMenuContent>
                        </DropdownMenu>
                    </div>
                </div>
                <div className="rounded-md border">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead className="w-9">
                                    <Checkbox
                                        aria-label="Select all visible orders"
                                        checked={
                                            allSelected
                                                ? true
                                                : orders.some((order) =>
                                                        selected.includes(
                                                            order.id,
                                                        ),
                                                    )
                                                  ? "indeterminate"
                                                  : false
                                        }
                                        onCheckedChange={selectAll}
                                    />
                                </TableHead>
                                {columns.status && (
                                    <TableHead>Status</TableHead>
                                )}
                                {columns.customer && (
                                    <TableHead>Customer</TableHead>
                                )}
                                <TableHead>Order</TableHead>
                                {columns.amount && (
                                    <TableHead className="text-right">
                                        Amount
                                    </TableHead>
                                )}
                                <TableHead className="w-9">
                                    <span className="sr-only">Actions</span>
                                </TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {orders.length ? (
                                orders.map((order) => (
                                    <TableRow
                                        key={order.id}
                                        data-state={
                                            selected.includes(order.id)
                                                ? "selected"
                                                : undefined
                                        }
                                    >
                                        <TableCell>
                                            <Checkbox
                                                aria-label={`Select order ${order.order_number}`}
                                                checked={selected.includes(
                                                    order.id,
                                                )}
                                                onCheckedChange={(checked) =>
                                                    toggleOrder(
                                                        order.id,
                                                        checked,
                                                    )
                                                }
                                            />
                                        </TableCell>
                                        {columns.status && (
                                            <TableCell>
                                                <Badge
                                                    variant="outline"
                                                    className="gap-1.5 border-0 p-0 font-normal capitalize"
                                                >
                                                    <span
                                                        className={`size-1.5 rounded-full ${order.status === "completed" ? "bg-emerald-500" : order.status === "pending" ? "bg-amber-500" : "bg-blue-500"}`}
                                                    />
                                                    {order.status}
                                                </Badge>
                                            </TableCell>
                                        )}
                                        {columns.customer && (
                                            <TableCell>
                                                <div className="text-xs">
                                                    {order.user?.email ||
                                                        order.user?.name ||
                                                        "Customer"}
                                                </div>
                                            </TableCell>
                                        )}
                                        <TableCell className="text-xs whitespace-nowrap">
                                            {order.order_number}
                                        </TableCell>
                                        {columns.amount && (
                                            <TableCell className="text-right text-xs font-medium whitespace-nowrap">
                                                {money(order.total)}
                                            </TableCell>
                                        )}
                                        <TableCell>
                                            <DropdownMenu>
                                                <DropdownMenuTrigger asChild>
                                                    <Button
                                                        variant="ghost"
                                                        size="icon"
                                                        className="size-7"
                                                        aria-label={`Actions for ${order.order_number}`}
                                                    >
                                                        <MoreHorizontal className="size-4" />
                                                    </Button>
                                                </DropdownMenuTrigger>
                                                <DropdownMenuContent align="end">
                                                    <DropdownMenuItem asChild>
                                                        <Link
                                                            href={route(
                                                                "admin.orders.show",
                                                                order.id,
                                                            )}
                                                        >
                                                            View order
                                                        </Link>
                                                    </DropdownMenuItem>
                                                </DropdownMenuContent>
                                            </DropdownMenu>
                                        </TableCell>
                                    </TableRow>
                                ))
                            ) : (
                                <TableRow>
                                    <TableCell
                                        colSpan={6}
                                        className="h-28 text-center text-sm text-muted-foreground"
                                    >
                                        {recentOrders.length
                                            ? "No matching orders."
                                            : "No orders yet."}
                                    </TableCell>
                                </TableRow>
                            )}
                        </TableBody>
                    </Table>
                </div>
                <div className="mt-3 flex items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span>
                        {
                            orders.filter((order) =>
                                selected.includes(order.id),
                            ).length
                        }{" "}
                        of {orders.length} row(s) selected.
                    </span>
                    {can["manage orders"] && (
                        <Button asChild variant="outline" size="sm">
                            <Link href={route("admin.orders.index")}>
                                View all orders
                            </Link>
                        </Button>
                    )}
                </div>
            </CardContent>
        </Card>
    );
    const inventoryPanel = (
        <Card className="shadow-none min-w-0">
            <CardHeader className="p-4">
                <CardTitle className="text-sm font-semibold">
                    Inventory alerts
                </CardTitle>
                <CardDescription className="text-xs">
                    Products that need your attention.
                </CardDescription>
            </CardHeader>
            <CardContent className="px-4 pb-4 space-y-4">
                {lowStockProducts.length ? (
                    lowStockProducts.map((product) => (
                        <div
                            key={product.id}
                            className="flex items-center justify-between gap-3"
                        >
                            <div className="flex min-w-0 items-center gap-3">
                                <div className="flex size-8 shrink-0 items-center justify-center rounded-md bg-muted">
                                    <Package className="size-4 text-muted-foreground" />
                                </div>
                                <div className="min-w-0">
                                    <p className="truncate text-xs font-medium">
                                        {product.name}
                                    </p>
                                    <p className="text-[11px] text-muted-foreground">
                                        Threshold: {product.low_stock_threshold}
                                    </p>
                                </div>
                            </div>
                            <Badge
                                variant="outline"
                                className="shrink-0 text-xs"
                            >
                                {product.stock} left
                            </Badge>
                        </div>
                    ))
                ) : (
                    <p className="py-6 text-xs text-muted-foreground">
                        No low-stock products.
                    </p>
                )}
                {can["view products"] && (
                    <Button
                        asChild
                        variant="outline"
                        size="sm"
                        className="w-full"
                    >
                        <Link href={route("admin.products.index")}>
                            Manage products
                        </Link>
                    </Button>
                )}
            </CardContent>
        </Card>
    );
    return (
        <AdminLayout>
            <Head title="Dashboard | FLUX Admin" />
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <h1 className="text-2xl font-bold tracking-tight">Dashboard</h1>
                <div className="flex gap-2">
                    <Button
                        size="sm"
                        onClick={download}
                        className="h-8 text-xs"
                    >
                        <Download className="size-3.5" />
                        Download
                    </Button>
                    <Select
                        value={String(filters.months)}
                        onValueChange={changePeriod}
                        disabled={loading}
                    >
                        <SelectTrigger
                            aria-label="Dashboard date range"
                            className="h-8 w-36 text-xs"
                        >
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            {[3, 6, 12].map((months) => (
                                <SelectItem key={months} value={String(months)}>
                                    Last {months} months
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>
            </div>
            <Tabs value={tab} onValueChange={setTab} className="space-y-4">
                <TabsList className="h-8 p-1">
                    <TabsTrigger value="overview" className="text-xs">
                        Overview
                    </TabsTrigger>
                    <TabsTrigger value="analytics" className="text-xs">
                        Analytics
                    </TabsTrigger>
                    {can["manage orders"] && (
                        <TabsTrigger value="orders" className="text-xs">
                            Orders
                        </TabsTrigger>
                    )}
                    {can["view products"] && (
                        <TabsTrigger value="inventory" className="text-xs">
                            Inventory
                        </TabsTrigger>
                    )}
                </TabsList>
                <TabsContent value="overview" className="space-y-4">
                    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                        {metrics.map((metric, i) => (
                            <Card
                                key={metric.label}
                                className="flex flex-col min-w-0 shadow-none"
                            >
                                <CardHeader className="flex flex-row items-center justify-between gap-2 px-4 pb-2 pt-4 space-y-0">
                                    <CardTitle className="flex items-center gap-1.5 text-xs font-medium">
                                        <metric.icon className="size-3.5 text-muted-foreground" />
                                        {metric.label}
                                    </CardTitle>
                                    <CircleHelp
                                        className="size-3 text-muted-foreground"
                                        aria-hidden="true"
                                    />
                                </CardHeader>
                                <CardContent className="flex-1 px-4 pb-2">
                                    <div className="flex items-center justify-between gap-2">
                                        <p
                                            className="text-2xl font-bold tracking-tight truncate"
                                            title={metric.value}
                                        >
                                            {metric.value}
                                        </p>
                                        {i < 3 && (
                                            <ChartContainer
                                                config={{
                                                    value: {
                                                        color: metric.color,
                                                    },
                                                }}
                                                className="h-9 w-20 shrink-0 aspect-auto"
                                            >
                                                <LineChart
                                                    data={chartRows.map(
                                                        (row) => ({
                                                            value:
                                                                i === 0
                                                                    ? row.customers
                                                                    : i === 1
                                                                      ? row.orders
                                                                      : row.completed
                                                                        ? row.revenue /
                                                                          row.completed
                                                                        : 0,
                                                        }),
                                                    )}
                                                >
                                                    <Line
                                                        isAnimationActive={
                                                            false
                                                        }
                                                        dataKey="value"
                                                        stroke={metric.color}
                                                        strokeWidth={1.4}
                                                        dot={false}
                                                    />
                                                </LineChart>
                                            </ChartContainer>
                                        )}
                                    </div>
                                    <p className="mt-1 text-[11px] text-muted-foreground">
                                        {metric.detail}
                                    </p>
                                    {i === 3 && (
                                        <ChartContainer
                                            config={{
                                                revenue: chartConfig.revenue,
                                            }}
                                            className="h-9 w-full aspect-auto mt-2"
                                        >
                                            <LineChart data={chartRows}>
                                                <Line
                                                    isAnimationActive={false}
                                                    dataKey="revenue"
                                                    stroke="#334155"
                                                    strokeWidth={1.5}
                                                    dot={{
                                                        r: 2,
                                                        fill: "white",
                                                    }}
                                                />
                                            </LineChart>
                                        </ChartContainer>
                                    )}
                                </CardContent>
                                <CardFooter className="flex justify-between border-t px-4 py-2 text-[11px]">
                                    {metric.link ? (
                                        <Link
                                            href={metric.link}
                                            className="font-medium hover:underline"
                                        >
                                            Details
                                        </Link>
                                    ) : (
                                        <button
                                            onClick={() => setTab("analytics")}
                                            className="font-medium hover:underline"
                                        >
                                            Details
                                        </button>
                                    )}
                                    {i === 3 ? (
                                        <span
                                            className={
                                                growth.isUp
                                                    ? "text-emerald-600"
                                                    : "text-red-500"
                                            }
                                        >
                                            {growth.percentage === null
                                                ? "New revenue"
                                                : `${growth.percentage || 0}%`}
                                        </span>
                                    ) : (
                                        <ArrowUpRight className="size-3 text-muted-foreground" />
                                    )}
                                </CardFooter>
                            </Card>
                        ))}
                    </div>
                    <div className="grid gap-4 xl:grid-cols-3">
                        <div className="xl:col-span-2 min-w-0">
                            {revenuePanel}
                        </div>
                        <Card className="min-w-0 shadow-none">
                            <CardHeader className="p-4 pb-1">
                                <CardTitle className="text-sm font-semibold">
                                    Orders
                                </CardTitle>
                                <p className="text-2xl font-bold tracking-tight">
                                    {number(
                                        chartRows.reduce(
                                            (total, row) => total + row.orders,
                                            0,
                                        ),
                                    )}
                                </p>
                                <CardDescription className="text-xs">
                                    Placed in the selected period
                                </CardDescription>
                            </CardHeader>
                            <CardContent className="p-4 pt-1">
                                <ChartContainer
                                    config={chartConfig}
                                    className="h-[200px] w-full aspect-auto"
                                >
                                    <BarChart
                                        data={chartRows}
                                        accessibilityLayer
                                    >
                                        <XAxis
                                            dataKey="month"
                                            tickLine={false}
                                            axisLine={false}
                                            tickFormatter={(value) =>
                                                value.split(" ")[0]
                                            }
                                            minTickGap={15}
                                        />
                                        <ChartTooltip
                                            content={<ChartTooltipContent />}
                                        />
                                        <Bar
                                            isAnimationActive={false}
                                            dataKey="orders"
                                            fill="#f4806b"
                                            radius={[3, 3, 0, 0]}
                                        />
                                        <Bar
                                            isAnimationActive={false}
                                            dataKey="completed"
                                            fill="#23a493"
                                            radius={[3, 3, 0, 0]}
                                        />
                                    </BarChart>
                                </ChartContainer>
                            </CardContent>
                        </Card>
                    </div>
                    <div className="grid gap-4 xl:grid-cols-3">
                        <div className="xl:col-span-2 min-w-0">
                            {ordersPanel}
                        </div>
                        <Card className="min-w-0 shadow-none">
                            <CardHeader className="p-4">
                                <CardTitle className="text-sm font-semibold">
                                    Recent customers
                                </CardTitle>
                                <CardDescription className="text-xs">
                                    The latest members of your store.
                                </CardDescription>
                            </CardHeader>
                            <CardContent className="space-y-5 px-4 pb-4">
                                {recentCustomers.length ? (
                                    recentCustomers.map((customer) => (
                                        <div
                                            key={customer.id}
                                            className="flex items-center gap-3"
                                        >
                                            <Avatar className="size-8">
                                                <AvatarFallback className="bg-muted text-[10px]">
                                                    {customer.name
                                                        .slice(0, 2)
                                                        .toUpperCase()}
                                                </AvatarFallback>
                                            </Avatar>
                                            <div className="min-w-0 flex-1">
                                                <p className="truncate text-xs font-medium">
                                                    {customer.name}
                                                </p>
                                                <p className="truncate text-[11px] text-muted-foreground">
                                                    {customer.email}
                                                </p>
                                            </div>
                                            <Badge
                                                variant="outline"
                                                className="text-[10px] font-normal"
                                            >
                                                {customer.email_verified_at
                                                    ? "Verified"
                                                    : "Pending"}
                                            </Badge>
                                        </div>
                                    ))
                                ) : (
                                    <p className="py-8 text-xs text-muted-foreground">
                                        No customers yet.
                                    </p>
                                )}
                            </CardContent>
                        </Card>
                    </div>
                </TabsContent>
                <TabsContent value="analytics">{revenuePanel}</TabsContent>
                <TabsContent value="orders">{ordersPanel}</TabsContent>
                <TabsContent value="inventory">{inventoryPanel}</TabsContent>
            </Tabs>
        </AdminLayout>
    );
}
