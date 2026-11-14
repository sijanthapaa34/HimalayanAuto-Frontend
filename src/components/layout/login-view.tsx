"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Eye, EyeOff, Loader2, Lock, User, Bike, MapPin, ShieldCheck, Wrench, ShoppingCart } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/store";
import { normalizeAuthUser } from "@/lib/roles";
import type { AuthEnvelope } from "@/lib/types";
import { toast } from "sonner";

export function LoginView() {
  const { setSession } = useAuth();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!identifier.trim() || !password) {
      setError("Please enter your email and password.");
      return;
    }
    setLoading(true);
    try {
      const res = await api.post<AuthEnvelope>("/api/auth/login", {
        email: identifier.trim(),
        password,
      });
      const user = normalizeAuthUser(res.data.user);
      setSession(user, {
        accessToken: res.data.accessToken,
        refreshToken: res.data.refreshToken,
      });
      toast.success(`Welcome back, ${user.name.split(" ")[0]}!`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Login failed";
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="h-dvh overflow-y-scroll overscroll-contain bg-slate-100 [scrollbar-gutter:stable]">
      <div className="min-h-full flex items-center justify-center p-4">
        <div className="w-full max-w-4xl grid md:grid-cols-2 rounded-lg overflow-hidden border border-slate-200 shadow-sm bg-white">
        {/* Brand panel */}
        <div className="bg-[#171b22] text-white p-8 flex flex-col justify-between hidden md:flex">
          <div>
            <div className="flex items-center gap-3">
              <div className="bg-orange-600 rounded p-2">
                <Bike className="h-6 w-6" />
              </div>
              <div>
                <p className="text-lg font-bold tracking-tight">CF Motor</p>
                <p className="text-[11px] text-slate-400">Management System</p>
              </div>
            </div>
            <p className="mt-8 text-sm text-slate-300 leading-relaxed">
              Garage, Service, Sales &amp; Inventory management for the CF Motor showroom and service center.
            </p>
            <ul className="mt-6 space-y-3 text-xs text-slate-400">
              <li className="flex items-center gap-2">
                <Wrench className="h-3.5 w-3.5 text-orange-500" /> Workshop job cards &amp; service history
              </li>
              <li className="flex items-center gap-2">
                <ShieldCheck className="h-3.5 w-3.5 text-orange-500" /> Centralized stock &amp; inventory control
              </li>
              <li className="flex items-center gap-2">
                <ShoppingCart className="h-3.5 w-3.5 text-orange-500" /> Point-of-sale &amp; invoicing
              </li>
            </ul>
          </div>
          <div className="flex items-center gap-2 text-[11px] text-slate-500">
            <MapPin className="h-3.5 w-3.5" /> Buddha Chowk, Pokhara, Nepal
          </div>
        </div>

        {/* Login form */}
        <div className="p-6 sm:p-8 flex flex-col justify-center">
          <div className="md:hidden flex items-center gap-2 mb-6">
            <div className="bg-orange-600 rounded p-1.5">
              <Bike className="h-4 w-4 text-white" />
            </div>
            <span className="font-bold">CF Motor</span>
          </div>
          <Card className="border-0 shadow-none">
            <CardHeader className="px-0 pt-0">
              <CardTitle className="text-lg">Staff Login</CardTitle>
              <CardDescription className="text-xs">
                Sign in with your staff account. Your role determines your dashboard.
              </CardDescription>
            </CardHeader>
            <CardContent className="px-0">
              <form onSubmit={handleLogin} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="email" className="text-xs">
                    Email or username
                  </Label>
                  <div className="relative">
                    <User className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                    <Input
                      id="email"
                      autoComplete="username"
                      className="pl-8 h-9"
                      placeholder="admin@himalayanauto.com"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      disabled={loading}
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="password" className="text-xs">
                    Password
                  </Label>
                  <div className="relative">
                    <Lock className="absolute left-2.5 top-2.5 h-3.5 w-3.5 text-muted-foreground" />
                    <Input
                      id="password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      className="pl-8 pr-9 h-9"
                      placeholder="••••••••"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      disabled={loading}
                    />
                    <button
                      type="button"
                      tabIndex={-1}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className="absolute right-2 top-2 text-muted-foreground hover:text-foreground"
                      onClick={() => setShowPassword((v) => !v)}
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
                {error && (
                  <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded px-3 py-2">{error}</p>
                )}
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-2 text-xs text-muted-foreground cursor-pointer">
                    <Checkbox checked={remember} onCheckedChange={(v) => setRemember(!!v)} className="h-3.5 w-3.5" />
                    Remember me
                  </label>
                  <button
                    type="button"
                    className="text-xs text-orange-600 hover:underline"
                    onClick={() => toast.info("Please contact the administrator at Buddha Chowk to reset your password.")}
                  >
                    Forgot password?
                  </button>
                </div>
                <Button type="submit" className="w-full h-9" disabled={loading}>
                  {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  {loading ? "Signing in..." : "Sign in"}
                </Button>
              </form>
              {/* <div className="mt-6 rounded-md bg-slate-50 border p-3">
                <p className="text-[11px] font-medium text-slate-600 mb-1.5">Demo accounts</p>
                <div className="grid grid-cols-3 gap-2 text-[10px] text-muted-foreground">
                  <button type="button" className="text-left hover:bg-white rounded p-1.5 border" onClick={() => { setIdentifier("admin@himalayanauto.com"); setPassword("Mahesh12345678"); }}>
                    <span className="block font-semibold text-slate-700">Owner</span>
                    admin@himalayanauto.com
                  </button>
                  <button type="button" className="text-left hover:bg-white rounded p-1.5 border" onClick={() => { setIdentifier("service"); setPassword("service123"); }}>
                    <span className="block font-semibold text-slate-700">Service</span>
                    service / service123
                  </button>
                  <button type="button" className="text-left hover:bg-white rounded p-1.5 border" onClick={() => { setIdentifier("sales"); setPassword("sales123"); }}>
                    <span className="block font-semibold text-slate-700">Sales</span>
                    sales / sales123
                  </button>
                </div>
              </div> */}
            </CardContent>
          </Card>
        </div>
        </div>
      </div>
    </div>
  );
}
