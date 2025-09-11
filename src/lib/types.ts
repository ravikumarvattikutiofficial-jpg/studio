
import { Timestamp } from 'firebase/firestore';

type Plan = {
  status: 'REQUESTED' | 'COMPLETED' | 'CANCELLED' | 'IMMEDIATE' | 'PLANNED' | 'ADMITTED' | null;
  date: Timestamp | string | Date | null;
  remarks?: string;
};

type LabPlan = {
  status: 'REQUESTED' | 'COMPLETED' | 'CANCELLED' | null;
  plan: Plan | null;
}

type PharmacyPlan = {
  status: 'PENDING' | 'COMPLETED' | null;
}

type RadiologyPlan = {
  tests: string[];
  plan: Plan | null;
}

export type Patient = {
  id: string;
  umrno: string;
  patientName: string;
  contactNumber: string;
  department: string;
  doctorName: string;
  registeredAt: Timestamp | string;
  appointmentType: 'NEW' | 'REVIEW';
  status: 'PENDING' | 'COMPLETED';
  doctorHasSaved?: boolean;
  
  // Fields for doctor's notes
  prescriptionImages?: (string | null)[]; // Array for two base64 encoded images
  pharmacy?: PharmacyPlan | null;
  labTests?: LabPlan | null;
  radiology?: RadiologyPlan | null;
  medicalAdmission?: Plan | null;
  surgicalAdmission?: Plan | null;
};

export const AppPermissions = {
    'front-office': 'Front Office',
    'doctor': 'Doctor View',
    'lab': 'Lab',
    'radiology': 'Radiology',
    'pharmacy': 'Pharmacy',
    'admission-desk': 'Admission Desk',
    'admin': 'Admin',
    'reports': 'Reports',
} as const;

export type AppPage = keyof typeof AppPermissions;


export interface UserProfile {
  uid: string;
  email: string;
  employeeId: string;
  permissions: {
    [K in AppPage]?: {
      read: boolean;
      write: boolean;
    }
  };
  departmentAccess?: string[]; // Array of department names
  radiologyTestAccess?: string[]; // Array of radiology test names
  locked: boolean;
}

export interface Doctor {
    id: string;
    name: string;
    department: string;
    patients: Patient[];
    completedCount: number;
    pendingCount: number;
    labPendingCount: number;
    radiologyPendingCount: number;
}

export interface Department {
    id: string;
    name: string;
    doctors: Doctor[];
    completedCount: number;
    pendingCount: number;
    labPendingCount: number;
    radiologyPendingCount: number;
}

export type DoctorRota = Department[];

