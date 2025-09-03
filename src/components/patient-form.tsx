"use client";

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { v4 as uuidv4 } from 'uuid';
import {
  Building,
  FileText,
  Loader2,
  MessageSquare,
  Phone,
  Stethoscope,
  User,
  Eraser
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import {
  RadioGroup,
  RadioGroupItem,
} from '@/components/ui/radio-group';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { patientFormSchema, type PatientFormData } from '@/lib/schemas';
import { useToast } from '@/hooks/use-toast';
import { validatePatientDetails } from '@/ai/flows/validate-patient-details';
import { categorizePatientReviews } from '@/ai/flows/categorize-patient-reviews';
import type { Patient } from '@/lib/types';

interface PatientFormProps {
  onRegisterSuccess: (patient: Patient) => void;
}

export function PatientForm({ onRegisterSuccess }: PatientFormProps) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { toast } = useToast();

  const form = useForm<PatientFormData>({
    resolver: zodResolver(patientFormSchema),
    defaultValues: {
      umrno: '',
      patientName: '',
      contactNumber: '',
      department: '',
      doctorName: '',
      reviewStatus: 'new',
      review: '',
    },
  });

  async function onSubmit(data: PatientFormData) {
    setIsSubmitting(true);
    try {
      const validationResult = await validatePatientDetails(data);

      if (!validationResult.isValid) {
        toast({
          variant: 'destructive',
          title: 'Validation Failed',
          description: validationResult.errors.join(' '),
        });
        // You could potentially map errors to fields here using form.setError
        return;
      }
      
      const storedPatientsRaw = localStorage.getItem('medi-register-patients');
      const pastReviews = storedPatientsRaw ? (JSON.parse(storedPatientsRaw) as Patient[]).map(p => p.review) : [];

      const reviewCategory = await categorizePatientReviews({
        newReview: data.review,
        pastReviews: pastReviews.slice(0, 5), // Use last 5 reviews
      });

      const newPatient: Patient = {
        id: uuidv4(),
        ...data,
        reviewCategory: reviewCategory.category,
        reviewReason: reviewCategory.reason,
        registeredAt: new Date().toISOString(),
      };

      onRegisterSuccess(newPatient);
      toast({
        title: 'Registration Successful',
        description: `${data.patientName} has been registered.`,
      });
      form.reset();
    } catch (error) {
      console.error('Submission failed:', error);
      toast({
        variant: 'destructive',
        title: 'An error occurred',
        description: 'Could not complete registration. Please try again.',
      });
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Card className="max-w-3xl mx-auto shadow-lg">
      <CardHeader>
        <CardTitle className="text-2xl font-headline">New Patient Registration</CardTitle>
        <CardDescription>Fill in the details below to register a new patient review.</CardDescription>
      </CardHeader>
      <CardContent>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              <FormField
                control={form.control}
                name="umrno"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>UMR Number</FormLabel>
                    <div className="relative">
                      <FileText className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
                      <FormControl>
                        <Input placeholder="e.g., UMRNO12345" {...field} className="pl-10" />
                      </FormControl>
                    </div>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="patientName"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Patient Name</FormLabel>
                     <div className="relative">
                       <User className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
                       <FormControl>
                        <Input placeholder="e.g., Ravi Kumar" {...field} className="pl-10" />
                      </FormControl>
                    </div>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="contactNumber"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Contact Number</FormLabel>
                    <div className="relative">
                      <Phone className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
                      <FormControl>
                        <Input placeholder="e.g., 9876543210" {...field} className="pl-10" />
                      </FormControl>
                    </div>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="department"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Department</FormLabel>
                     <div className="relative">
                      <Building className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
                       <FormControl>
                        <Input placeholder="e.g., Orthopedics" {...field} className="pl-10" />
                      </FormControl>
                    </div>
                    <FormMessage />
                  </FormItem>
                )}
              />
               <FormField
                control={form.control}
                name="doctorName"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Doctor's Name</FormLabel>
                     <div className="relative">
                      <Stethoscope className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
                       <FormControl>
                        <Input placeholder="e.g., Dr. Nirmal" {...field} className="pl-10" />
                      </FormControl>
                    </div>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="reviewStatus"
                render={({ field }) => (
                  <FormItem className="space-y-3">
                    <FormLabel>Review Status</FormLabel>
                    <FormControl>
                      <RadioGroup
                        onValueChange={field.onChange}
                        defaultValue={field.value}
                        className="flex items-center space-x-4"
                      >
                        <FormItem className="flex items-center space-x-2 space-y-0">
                          <FormControl>
                            <RadioGroupItem value="new" />
                          </FormControl>
                          <FormLabel className="font-normal">New</FormLabel>
                        </FormItem>
                        <FormItem className="flex items-center space-x-2 space-y-0">
                          <FormControl>
                            <RadioGroupItem value="follow-up" />
                          </FormControl>
                          <FormLabel className="font-normal">Follow-up</FormLabel>
                        </FormItem>
                      </RadioGroup>
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            <FormField
              control={form.control}
              name="review"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Patient Review</FormLabel>
                   <div className="relative">
                      <MessageSquare className="absolute left-3 top-3 h-5 w-5 text-muted-foreground" />
                      <FormControl>
                        <Textarea
                          placeholder="Describe the patient's condition or feedback..."
                          className="resize-y min-h-[100px] pl-10"
                          {...field}
                        />
                      </FormControl>
                    </div>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="flex justify-end space-x-4 pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={() => form.reset()}
                disabled={isSubmitting}
              >
                <Eraser className="mr-2 h-4 w-4" />
                Clear
              </Button>
              <Button type="submit" disabled={isSubmitting} className="w-32 bg-accent hover:bg-accent/90">
                {isSubmitting ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  'Register'
                )}
              </Button>
            </div>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}