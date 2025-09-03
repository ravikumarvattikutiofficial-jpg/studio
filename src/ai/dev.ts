import { config } from 'dotenv';
config();

import '@/ai/flows/categorize-patient-reviews.ts';
import '@/ai/flows/validate-patient-details.ts';