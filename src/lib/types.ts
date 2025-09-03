export type Patient = {
  id: string;
  umrno: string;
  patientName: string;
  contactNumber: string;
  department: string;
  doctorName: string;
  registeredAt: string;
  appointmentType: 'NEW' | 'REVIEW';
  status: 'PENDING' | 'COMPLETED';
};
