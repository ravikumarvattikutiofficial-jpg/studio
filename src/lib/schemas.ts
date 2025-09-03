import { z } from 'zod';

export const patientFormSchema = z.object({
  umr_no: z.string().min(1, 'UMR Number is required.').regex(/^\d+$/, 'UMR number must contain only digits.'),
  patientName: z.string().min(1, 'Patient name is required.'),
  contactNumber: z
    .string()
    .min(1, 'Contact number is required.')
    .regex(/^\d{10}$/, 'Contact number must be 10 digits.'),
  department: z.string().min(1, 'Department is required.'),
  doctorName: z.string().min(1, "Doctor's name is required."),
  appointmentType: z.enum(['NEW', 'REVIEW'], {
    required_error: 'You need to select an appointment type.',
  }),
});

export type PatientFormData = z.infer<typeof patientFormSchema>;

    