import React from "react";
import { MapPin } from "lucide-react";

export default function ShippingForm({ data, setData, errors }) {
    return (
        <section>
            <div className="flex items-center gap-4 mb-10">
                <MapPin size={20} className="text-slate-900" />
                <h2 className="text-xl font-black uppercase tracking-tight text-slate-900">
                    Shipping Information
                </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-x-10 gap-y-12">
                {/* Full Name */}
                <div className="md:col-span-2 space-y-1">
                    <label htmlFor="full_name" className="text-[10px] tracking-[0.3em] uppercase opacity-50 block">
                        Receiver Full Name
                    </label>
                    <input
                        id="full_name"
                        name="full_name"
                        autoComplete="name"
                        required
                        maxLength={255}
                        aria-invalid={Boolean(errors.full_name)}
                        aria-describedby={errors.full_name ? "full_name-error" : undefined}
                        type="text"
                        value={data.full_name}
                        onChange={(e) => setData("full_name", e.target.value)}
                        className="w-full border-t-0 border-x-0 border-b-2 border-slate-200 py-3 focus:border-slate-900 outline-none transition-all font-bold text-slate-900 px-0"
                        placeholder="e.g. ALEXANDER MCQUEEN"
                    />
                    {errors.full_name && (
                        <div id="full_name-error" role="alert" className="text-red-500 text-[10px] font-bold uppercase mt-2">{errors.full_name}</div>
                    )}
                </div>

                {/* Phone Number */}
                <div className="space-y-1">
                    <label htmlFor="phone" className="text-[10px] tracking-[0.3em] uppercase opacity-50 block">
                        Phone Number
                    </label>
                    <input
                        id="phone"
                        inputMode="tel"
                        name="phone"
                        autoComplete="tel"
                        required
                        maxLength={30}
                        aria-invalid={Boolean(errors.phone)}
                        aria-describedby={errors.phone ? "phone-error" : undefined}
                        type="tel"
                        value={data.phone}
                        onChange={(e) => setData("phone", e.target.value)}
                        className="w-full border-t-0 border-x-0 border-b-2 border-slate-200 py-3 focus:border-slate-900 outline-none transition-all font-bold text-slate-900 px-0"
                        placeholder="+63 --- --- ----"
                    />
                    {errors.phone && (
                        <div id="phone-error" role="alert" className="text-red-500 text-[10px] font-bold uppercase mt-2">{errors.phone}</div>
                    )}
                </div>

                {/* Postal Code */}
                <div className="space-y-1">
                    <label htmlFor="postal_code" className="text-[10px] tracking-[0.3em] uppercase opacity-50 block">
                        Postal Code
                    </label>
                    <input
                        id="postal_code"
                        name="postal_code"
                        autoComplete="postal-code"
                        required
                        maxLength={10}
                        aria-invalid={Boolean(errors.postal_code)}
                        aria-describedby={errors.postal_code ? "postal_code-error" : undefined}
                        type="text"
                        value={data.postal_code}
                        onChange={(e) => setData("postal_code", e.target.value)}
                        className="w-full border-t-0 border-x-0 border-b-2 border-slate-200 py-3 focus:border-slate-900 outline-none transition-all font-bold text-slate-900 px-0"
                    />
                    {errors.postal_code && <div id="postal_code-error" role="alert" className="text-red-500 text-[10px] font-bold uppercase mt-2">{errors.postal_code}</div>}
                </div>

                {/* Complete Address */}
                <div className="md:col-span-2 space-y-1">
                    <label htmlFor="address" className="text-[10px] tracking-[0.3em] uppercase opacity-50 block">
                        Street Address / House No.
                    </label>
                    <input
                        id="address"
                        name="address"
                        autoComplete="street-address"
                        required
                        maxLength={500}
                        aria-invalid={Boolean(errors.address)}
                        aria-describedby={errors.address ? "address-error" : undefined}
                        type="text"
                        value={data.address}
                        onChange={(e) => setData("address", e.target.value)}
                        className="w-full border-t-0 border-x-0 border-b-2 border-slate-200 py-3 focus:border-slate-900 outline-none transition-all font-bold text-slate-900 px-0"
                        placeholder="FLAT, STREET, DISTRICT"
                    />
                    {errors.address && (
                        <div id="address-error" role="alert" className="text-red-500 text-[10px] font-bold uppercase mt-2">{errors.address}</div>
                    )}
                </div>

                {/* City */}
                <div className="md:col-span-2 space-y-1">
                    <label htmlFor="city" className="text-[10px] tracking-[0.3em] uppercase opacity-50 block">
                        City / Province
                    </label>
                    <input
                        id="city"
                        name="city"
                        autoComplete="address-level2"
                        required
                        maxLength={100}
                        aria-invalid={Boolean(errors.city)}
                        aria-describedby={errors.city ? "city-error" : undefined}
                        type="text"
                        value={data.city}
                        onChange={(e) => setData("city", e.target.value)}
                        className="w-full border-t-0 border-x-0 border-b-2 border-slate-200 py-3 focus:border-slate-900 outline-none transition-all font-bold text-slate-900 px-0"
                    />
                    {errors.city && <div id="city-error" role="alert" className="text-red-500 text-[10px] font-bold uppercase mt-2">{errors.city}</div>}
                </div>
            </div>
        </section>
    );
}
