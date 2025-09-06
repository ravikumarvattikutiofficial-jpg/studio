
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
  reviewPending?: boolean;
  doctorHasSaved?: boolean;
  
  // Fields for doctor's notes
  prescriptionImages?: (string | null)[]; // Array for two base64 encoded images
  pharmacy?: PharmacyPlan | null;
  labTests?: LabPlan | null;
  radiology?: RadiologyPlan | null;
  medicalAdmission?: Plan | null;
  surgicalAdmission?: Plan | null;
};
