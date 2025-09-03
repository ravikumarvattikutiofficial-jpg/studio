'use server';

/**
 * @fileOverview A flow to validate patient details entered in a form.
 *
 * - validatePatientDetails - A function that validates patient details.
 * - ValidatePatientDetailsInput - The input type for the validatePatientDetails function.
 * - ValidatePatientDetailsOutput - The return type for the validatePatientDetails function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';

const ValidatePatientDetailsInputSchema = z.object({
  umrno: z
    .string()
    .describe('Unique Medical Record Number (UMRNO), e.g., UMRNO12345')
    .regex(/^UMRNO\d+$/, 'Must start with UMRNO followed by digits'),
  patientName: z.string().describe('Patient name, e.g., Ravi'),
  contactNumber: z
    .string()
    .describe('Contact number, e.g., 9676178043')
    .regex(/^\d{10}$/, 'Must be a 10-digit number'),
  department: z.string().describe('Department, e.g., Ortho'),
  doctorName: z.string().describe('Doctor name, e.g., Nirmal'),
  reviewStatus: z.enum(['new', 'follow-up']).describe('Review status'),
});
export type ValidatePatientDetailsInput = z.infer<
  typeof ValidatePatientDetailsInputSchema
>;

const ValidatePatientDetailsOutputSchema = z.object({
  isValid: z.boolean().describe('Whether the patient details are valid.'),
  errors: z
    .array(z.string())
    .describe('List of validation errors, if any.'),
});
export type ValidatePatientDetailsOutput = z.infer<
  typeof ValidatePatientDetailsOutputSchema
>;

export async function validatePatientDetails(
  input: ValidatePatientDetailsInput
): Promise<ValidatePatientDetailsOutput> {
  return validatePatientDetailsFlow(input);
}

const prompt = ai.definePrompt({
  name: 'validatePatientDetailsPrompt',
  input: {schema: ValidatePatientDetailsInputSchema},
  output: {schema: ValidatePatientDetailsOutputSchema},
  prompt: `You are a medical data validation expert. Review the following patient details and identify any errors or missing information.  Specifically, check if the UMRNO starts with \"UMRNO\" followed by digits, if the contact number is a 10-digit number, and if all fields are populated. Return a list of errors, or an empty list if the details are valid.

Patient Details:
UMRNO: {{{umrno}}}
Patient Name: {{{patientName}}}
Contact Number: {{{contactNumber}}}
Department: {{{department}}}
Doctor Name: {{{doctorName}}}
Review Status: {{{reviewStatus}}}

Respond in JSON format, following this schema:
${JSON.stringify(ValidatePatientDetailsOutputSchema.shape)}`,
});

const validatePatientDetailsFlow = ai.defineFlow(
  {
    name: 'validatePatientDetailsFlow',
    inputSchema: ValidatePatientDetailsInputSchema,
    outputSchema: ValidatePatientDetailsOutputSchema,
  },
  async input => {
    try {
      ValidatePatientDetailsInputSchema.parse(input);
      const {output} = await prompt(input);
      return {
        isValid: output?.errors.length === 0,
        errors: output?.errors || [],
      };
    } catch (error: any) {
      if (error instanceof z.ZodError) {
        //If Zod throws an error, return the list of issues
        const errors = error.errors.map(err => err.message);
        return {
          isValid: false,
          errors: errors,
        };
      } else {
        // If not a Zod error, return a generic error message
        console.error('Unexpected error during validation:', error);
        return {
          isValid: false,
          errors: ['An unexpected error occurred during validation.'],
        };
      }
    }
  }
);
