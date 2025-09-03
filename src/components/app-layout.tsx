
"use client";

import React, { useState, useEffect } from 'react';
import { usePathname } from 'next/navigation';
import Link from 'next/link';
import { ClipboardPlus, LayoutDashboard, Lock, Stethoscope, User, Users } from 'lucide-react';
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

const menuItems = [
  { href: '/front-office', label: 'Front Office', icon: LayoutDashboard },
  { href: '/doctor', label: 'Doctor View', icon: Stethoscope, disabled: true, tag: 'Soon' },
];

export function AppLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [isClient, setIsClient] = useState(false);

  useEffect(() => {
    setIsClient(true);
  }, []);


  return (
    <SidebarProvider>
       {isClient ? (
        <>
          <Sidebar>
            <SidebarHeader>
              <div className="flex items-center gap-2">
                <ClipboardPlus className="w-6 h-6 text-primary" />
                <h1 className="text-xl font-bold tracking-tight text-primary font-headline">
                  Renova Century Pulse
                </h1>
              </div>
            </SidebarHeader>
            <SidebarContent>
              <SidebarMenu>
                {menuItems.map((item) => (
                  <SidebarMenuItem key={item.href}>
                    <Link href={item.disabled ? '#' : item.href} tabIndex={-1} aria-disabled={item.disabled}>
                      <SidebarMenuButton
                        asChild
                        isActive={!item.disabled && pathname.startsWith(item.href)}
                        disabled={item.disabled}
                        className={item.disabled ? 'cursor-not-allowed opacity-50' : ''}
                      >
                        <span>
                          <item.icon />
                          <span>{item.label}</span>
                          {item.tag && (
                            <span className="ml-auto text-xs bg-muted text-muted-foreground px-2 py-0.5 rounded-full">
                              {item.tag}
                            </span>
                          )}
                        </span>
                      </SidebarMenuButton>
                    </Link>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarContent>
            <SidebarFooter>
                <div className="flex items-center gap-3 p-2 rounded-lg bg-sidebar-accent">
                    <Avatar>
                        <AvatarImage src="https://picsum.photos/100" alt="User avatar" />
                        <AvatarFallback>U</AvatarFallback>
                    </Avatar>
                    <div className="flex flex-col">
                        <span className="text-sm font-semibold text-sidebar-primary-foreground">Admin User</span>
                        <span className="text-xs text-sidebar-muted-foreground">admin@renova.com</span>
                    </div>
                </div>
            </SidebarFooter>
          </Sidebar>
          <SidebarInset>
            <header className="flex items-center justify-between p-4 border-b bg-primary text-primary-foreground">
              <SidebarTrigger className="text-primary-foreground hover:text-primary-foreground hover:bg-primary/90" />
              <h2 className="text-lg font-semibold">
                {menuItems.find(item => pathname.startsWith(item.href))?.label || 'Dashboard'}
              </h2>
              <Button variant="outline" size="sm" className="bg-primary-foreground text-primary hover:bg-primary-foreground/90">
                <Lock className="w-4 h-4 mr-2" />
                Logout
              </Button>
            </header>
            <main className="flex-1 p-4 overflow-y-auto">
                {children}
            </main>
             <footer className="py-4 mt-auto border-t">
                <div className="container text-center text-muted-foreground text-sm">
                    &copy; {new Date().getFullYear()} Renova Century Pulse. All rights reserved.
                </div>
            </footer>
          </SidebarInset>
        </>
      ) : (
        <div>{children}</div>
      )}
    </SidebarProvider>
  );
}
