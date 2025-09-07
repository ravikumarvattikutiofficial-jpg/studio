
"use client";

import React, { useState, useEffect } from 'react';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { ClipboardPlus, LayoutDashboard, Lock, Stethoscope, ShieldCheck, FlaskConical, Atom, Pill, ClipboardCheck } from 'lucide-react';
import {
  SidebarProvider,
  Sidebar,
  SidebarHeader,
  SidebarContent,
  SidebarMenu,
  SidebarMenuItem,
  SidebarMenuButton,
  SidebarFooter,
  SidebarTrigger,
  SidebarInset,
} from '@/components/ui/sidebar';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from './ui/avatar';
import { useAuth } from '@/context/auth-context';
import { AppPage, AppPermissions } from '@/lib/types';


const allMenuItems: { href: string; label: string; icon: React.ElementType, page: AppPage }[] = [
  { href: '/front-office', label: 'Front Office', icon: LayoutDashboard, page: 'front-office' },
  { href: '/doctor', label: 'Doctor View', icon: Stethoscope, page: 'doctor' },
  { href: '/lab', label: 'Lab', icon: FlaskConical, page: 'lab' },
  { href: '/radiology', label: 'Radiology', icon: Atom, page: 'radiology' },
  { href: '/pharmacy', label: 'Pharmacy', icon: Pill, page: 'pharmacy' },
  { href: '/admission-desk', label: 'Admission Desk', icon: ClipboardCheck, page: 'admission-desk' },
  { href: '/admin', label: 'Admin', icon: ShieldCheck, page: 'admin' },
];

export function AppLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { user, userProfile, logout, loading } = useAuth();
  const [isClient, setIsClient] = useState(false);

  useEffect(() => {
    setIsClient(true);
  }, []);

  const visibleMenuItems = allMenuItems.filter(item => {
    if (!userProfile?.permissions) return false;
    // Admin sees all pages
    if (userProfile.permissions.admin?.read) return true;
    return userProfile.permissions[item.page]?.read;
  });

  const currentPageLabel = allMenuItems.find(item => pathname.startsWith(item.href))?.label || 'Dashboard';
  
  if (loading) {
    return null; // Or a loading spinner, but AuthProvider already has one
  }
  
  // Don't render the layout on public pages
  if (!user || !userProfile) {
    return <>{children}</>;
  }

  // Prevents hydration mismatch
  if (!isClient) {
    return <>{children}</>;
  }

  return (
    <SidebarProvider>
      <Sidebar>
        <SidebarHeader>
          <div className="flex items-center gap-3">
            <ClipboardPlus className="w-8 h-8 text-primary" />
            <div>
              <h1 className="text-xl font-bold tracking-tight text-primary font-headline">
                Renova Century
              </h1>
              <p className="text-xs text-accent font-semibold">Patient Tracker</p>
            </div>
          </div>
        </SidebarHeader>
        <SidebarContent>
          <SidebarMenu>
            {visibleMenuItems.map((item) => (
              <SidebarMenuItem key={item.href}>
                <Link href={item.href}>
                  <SidebarMenuButton
                    isActive={pathname.startsWith(item.href)}
                  >
                    <item.icon />
                    <span>{item.label}</span>
                  </SidebarMenuButton>
                </Link>
              </SidebarMenuItem>
            ))}
          </SidebarMenu>
        </SidebarContent>
        <SidebarFooter>
            <div className="flex items-center gap-3 p-2 rounded-lg bg-sidebar-accent">
                <Avatar>
                    <AvatarImage src="https://picsum.photos/100" alt="User avatar" data-ai-hint="profile avatar" />
                    <AvatarFallback>{userProfile.email?.[0].toUpperCase()}</AvatarFallback>
                </Avatar>
                <div className="flex flex-col truncate">
                    <span className="text-sm font-semibold text-sidebar-primary-foreground truncate">{userProfile.email}</span>
                    <span className="text-xs text-sidebar-muted-foreground">Online</span>
                </div>
            </div>
        </SidebarFooter>
      </Sidebar>
      <SidebarInset>
        <header className="flex items-center justify-between p-4 border-b bg-primary text-primary-foreground">
          <SidebarTrigger className="text-primary-foreground hover:text-primary-foreground hover:bg-primary/90" />
          <h2 className="text-lg font-semibold">
            {currentPageLabel}
          </h2>
          <Button variant="outline" size="sm" className="bg-primary-foreground text-primary hover:bg-primary-foreground/90" onClick={logout}>
            <Lock className="w-4 h-4 mr-2" />
            Logout
          </Button>
        </header>
        <main className="flex-1 p-4 overflow-y-auto">
            {children}
        </main>
         <footer className="py-4 mt-auto border-t">
            <div className="container text-center text-muted-foreground text-sm">
                &copy; {new Date().getFullYear()} Renova Century. All rights reserved.
            </div>
        </footer>
      </SidebarInset>
    </SidebarProvider>
  );
}
