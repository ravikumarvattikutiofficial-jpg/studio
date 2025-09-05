
import { Timestamp } from 'firebase/firestore';

type Plan = {
  status: 'REQUESTED' | 'COMPLETED' | 'CANCELLED' | 'IMMEDIATE' | 'PLANNED';
  date: Timestamp | string | Date | null;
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
  prescriptionImages?: (string | null)[]; // Array for two base64 encoded images
  pharmacy?: boolean;
  labTests?: Plan | null;
  radiology?: Plan | null;
  medicalAdmission?: Plan | null;
  surgicalAdmission?: Plan | null;
};
