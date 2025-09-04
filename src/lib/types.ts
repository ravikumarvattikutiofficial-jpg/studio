
import { Timestamp } from 'firebase/firestore';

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
  
  // New fields for doctor's notes
  prescriptionImage?: string; // Base64 encoded image
  pharmacy?: boolean;
  labTests?: string[];
  radiologyTests?: string[];
};
