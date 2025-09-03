import { z } from 'zod';

export const patientFormSchema = z.object({
  umrno: z
    .string()
    .min(1, 'UMRNO is required.')
    .regex(/^UMRNO\d+$/, 'Invalid format. Example: UMRNO12345'),
  patientName: z.string().min(1, 'Patient name is required.'),
  contactNumber: z
    .string()
    .min(1, 'Contact number is required.')
    .regex(/^\d{10}$/, 'Contact number must be 10 digits.'),
  department: z.string().min(1, 'Department is required.'),
  doctorName: z.string().min(1, "Doctor's name is required."),
  reviewStatus: z.enum(['new', 'follow-up'], {
    required_error: 'You need to select a review status.',
  }),
  review: z.string().min(10, 'Review must be at least 10 characters long.'),
});

export type PatientFormData = z.infer<typeof patientFormSchema>;
