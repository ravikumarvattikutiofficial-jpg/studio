
import { Timestamp } from 'firebase/firestore';

export type Patient = {
  id: string;
  umrno: string;
  patientName: string;
  contactNumber: string;
  department: string;
  doctorName: string;
  registeredAt: Timestamp | string; // Firestore uses Timestamp, but we might handle strings for form submission
  appointmentType: 'NEW' | 'REVIEW';
  status: 'PENDING' | 'COMPLETED';
  deptId?: string; // Match firestore data
};
