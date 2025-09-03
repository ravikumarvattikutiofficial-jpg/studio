// categorize-patient-reviews.ts
'use server';

/**
 * @fileOverview Categorizes patient reviews based on past review content to help medical staff
 * prioritize urgent cases. The flow takes the new review and past reviews as input, and returns
 * a category (e.g., "Urgent", "Routine") for the new review.
 *
 * - categorizePatientReviews - A function that categorizes patient reviews.
 * - CategorizePatientReviewsInput - The input type for the categorizePatientReviews function.
 * - CategorizePatientReviewsOutput - The return type for the categorizePatientReviews function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';

const CategorizePatientReviewsInputSchema = z.object({
  newReview: z.string().describe('The new patient review to categorize.'),
  pastReviews: z.array(z.string()).describe('An array of past patient reviews.'),
});

export type CategorizePatientReviewsInput = z.infer<
  typeof CategorizePatientReviewsInputSchema
>;

const CategorizePatientReviewsOutputSchema = z.object({
  category: z
    .string()
    .describe(
      'The category of the new patient review, e.g., Urgent, Routine, Informational.'
    ),
  reason: z
    .string()
    .describe(
      'The reason for the categorization, based on the content of the reviews.'
    ),
});

export type CategorizePatientReviewsOutput = z.infer<
  typeof CategorizePatientReviewsOutputSchema
>;

export async function categorizePatientReviews(
  input: CategorizePatientReviewsInput
): Promise<CategorizePatientReviewsOutput> {
  return categorizePatientReviewsFlow(input);
}

const categorizePatientReviewsPrompt = ai.definePrompt({
  name: 'categorizePatientReviewsPrompt',
  input: {schema: CategorizePatientReviewsInputSchema},
  output: {schema: CategorizePatientReviewsOutputSchema},
  prompt: `You are a medical review categorization expert. Given a new patient review and a list of past reviews,
your task is to categorize the new review based on its urgency and informational content.

Here are the past reviews:{{#each pastReviews}}\n- {{{this}}}{{/each}}

Here is the new review: {{{newReview}}}

Based on the above information, categorize the new review into one of the following categories: Urgent, Routine, Informational. Also provide a brief reason for the categorization.

Ensure that the category and reason are concise and directly related to the content of the reviews. Output the category and the reason.`,
});

const categorizePatientReviewsFlow = ai.defineFlow(
  {
    name: 'categorizePatientReviewsFlow',
    inputSchema: CategorizePatientReviewsInputSchema,
    outputSchema: CategorizePatientReviewsOutputSchema,
  },
  async input => {
    const {output} = await categorizePatientReviewsPrompt(input);
    return output!;
  }
);
