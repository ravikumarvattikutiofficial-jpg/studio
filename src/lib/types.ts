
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
  deptId?: string; // Match firestore data
  
  // New fields for doctor's notes
  prescriptionNotes?: string;
  labTests?: string[];
  radiologyTests?: {
    [key: string]: {
      schedule: 'IMMEDIATE' | 'PLANNED';
      date?: Timestamp;
    } | undefined;
  };
  medicalAdmission?: {
    schedule: 'IMMEDIATE' | 'PLANNED';
    date?: Timestamp;
  };
  surgicalAdmission?: {
    schedule: 'IMMEDIATE' | 'PLANNED';
    date?: Timestamp;
  };
};

