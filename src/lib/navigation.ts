
import { LayoutDashboard, Stethoscope, FlaskConical, Atom, Pill, ClipboardCheck, ShieldCheck, PieChart } from 'lucide-react';
import type { AppPage } from '@/lib/types';
import React from 'react';

export const allMenuItems: { href: string; label: string; icon: React.ElementType, page: AppPage }[] = [
  { href: '/front-office', label: 'Front Office', icon: LayoutDashboard, page: 'front-office' },
  { href: '/doctor', label: 'Doctor View', icon: Stethoscope, page: 'doctor' },
  { href: '/lab', label: 'Lab', icon: FlaskConical, page: 'lab' },
  { href: '/radiology', label: 'Radiology', icon: Atom, page: 'radiology' },
  { href: '/pharmacy', label: 'Pharmacy', icon: Pill, page: 'pharmacy' },
  { href: '/admission-desk', label: 'Admission Desk', icon: ClipboardCheck, page: 'admission-desk' },
  { href: '/admin', label: 'Admin', icon: ShieldCheck, page: 'admin' },
  { href: '/reports', label: 'Reports', icon: PieChart, page: 'reports' },
];

    