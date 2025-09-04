
import { Timestamp } from 'firebase/firestore';

type Plan = {
  status: 'IMMEDIATE' | 'PLANNED';
  date: Timestamp | string | null;
};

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
  
  // Fields for doctor's notes
  prescriptionImage?: string; // Base64 encoded image
  pharmacy?: boolean;
  labTests?: boolean;
  radiology?: Plan | null;
  medicalAdmission?: Plan | null;
  surgicalAdmission?: Plan | null;
};

    