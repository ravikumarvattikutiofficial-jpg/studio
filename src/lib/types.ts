export type Patient = {
  id: string;
  umrno: string;
  patientName: string;
  contactNumber: string;
  department: string;
  doctorName: string;
  reviewStatus: 'new' | 'follow-up';
  review: string;
  reviewCategory?: string;
  reviewReason?: string;
  registeredAt: string;
};
