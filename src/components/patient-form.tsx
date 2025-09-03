"use client";

import React, { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { v4 as uuidv4 } from 'uuid';
import {
  Building,
  Loader2,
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
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { patientFormSchema, type PatientFormData } from '@/lib/schemas';
import { useToast } from '@/hooks/use-toast';
import type { Patient } from '@/lib/types';
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover';
import { Command, CommandEmpty, CommandGroup, CommandItem, CommandList } from './ui/command';
import { RadioGroup, RadioGroupItem } from './ui/radio-group';

interface PatientFormProps {
  onRegisterSuccess: (patient: Patient) => void;
  allPatients: Patient[];
}

export function PatientForm({ onRegisterSuccess, allPatients }: PatientFormProps) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { toast } = useToast();
  const [isPatientSelected, setIsPatientSelected] = useState(false);
  const [isPopoverOpen, setIsPopoverOpen] = useState(false);

  const form = useForm<PatientFormData>({
    resolver: zodResolver(patientFormSchema),
    defaultValues: {
      umr_no: '',
      patientName: '',
      contactNumber: '',
      department: '',
      doctorName: '',
      appointmentType: 'NEW',
    },
  });

  const umrNoValue = form.watch('umr_no');

  const filteredPatients = umrNoValue
    ? allPatients.filter(p => 
        p.umrno.replace('UMR', '').toLowerCase().startsWith(umrNoValue.toLowerCase())
      ).slice(0, 10)
    : [];

  useEffect(() => {
    if (umrNoValue && filteredPatients.length > 0 && !isPatientSelected) {
      setIsPopoverOpen(true);
    } else {
      setIsPopoverOpen(false);
    }
  }, [umrNoValue, filteredPatients.length, isPatientSelected]);

  const handlePatientSelect = (patient: Patient) => {
    setIsPatientSelected(true);
    form.reset({
      umr_no: patient.umrno.replace('UMR', ''),
      patientName: patient.patientName,
      contactNumber: patient.contactNumber,
      department: patient.department,
      doctorName: patient.doctorName,
      appointmentType: 'REVIEW'
    });
    setIsPopoverOpen(false);
  };
  
  const handleUmrChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    // This is where the error was. If a patient was previously selected,
    // this would fire on every keystroke, resetting other fields and
    // preventing the user from typing.
    if (isPatientSelected) {
        setIsPatientSelected(false);
        // Resetting other fields should happen when the user *starts* typing a new UMR, not on every change.
        // A better way is to handle the reset inside the input's onChange directly if needed,
        // or just let the user clear the form manually.
        // For now, let's just allow typing.
        form.setValue('patientName', '');
        form.setValue('contactNumber', '');
        form.setValue('department', '');
        form.setValue('doctorName', '');
        form.setValue('appointmentType', 'NEW');
    }
    form.setValue('umr_no', e.target.value);
  };

  const handleClear = () => {
    form.reset({
        umr_no: '', 
        patientName: '', 
        contactNumber: '', 
        department: '', 
        doctorName: '', 
        appointmentType: 'NEW'
    });
    setIsPatientSelected(false);
  };

  async function onSubmit(data: PatientFormData) {
    setIsSubmitting(true);
    try {
      const umrno = `UMR${data.umr_no}`;
      
      const patientData = {
        patientName: data.patientName.toUpperCase(),
        contactNumber: data.contactNumber,
        department: data.department.toUpperCase(),
        doctorName: data.doctorName.toUpperCase(),
        appointmentType: data.appointmentType,
        registeredAt: new Date().toISOString(),
      };

      const existingPatient = allPatients.find(p => p.umrno === umrno);

      if (existingPatient && isPatientSelected) {
         const updatedPatient: Patient = {
          ...existingPatient,
          ...patientData,
        };
        onRegisterSuccess(updatedPatient);
        toast({
          title: 'Appointment Scheduled',
          description: `Appointment successfully scheduled for existing patient ${data.patientName}.`,
        });
      } else {
        const newPatient: Patient = {
          id: uuidv4(),
          umrno: umrno,
          ...patientData,
        };
        onRegisterSuccess(newPatient);
        toast({
          title: 'Registration & Appointment Successful',
          description: `New patient ${data.patientName} has been registered and an appointment is scheduled.`,
        });
      }
      handleClear();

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
        <CardTitle className="text-2xl font-headline">New Appointment</CardTitle>
        <CardDescription>Fill in the details below to schedule an appointment.</CardDescription>
      </CardHeader>
      <CardContent>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              <FormField
                control={form.control}
                name="umr_no"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>UMR Number</FormLabel>
                    <div className="flex items-center">
                       <span className="inline-flex items-center px-3 rounded-l-md border border-r-0 border-input bg-background text-sm text-muted-foreground">UMR</span>
                        <Popover open={isPopoverOpen} onOpenChange={setIsPopoverOpen}>
                            <PopoverTrigger asChild>
                                <FormControl>
                                    <Input
                                        placeholder="12345"
                                        className="rounded-l-none uppercase"
                                        {...field}
                                        onChange={(e) => {
                                          if (isPatientSelected) {
                                            setIsPatientSelected(false);
                                            form.setValue('patientName', '');
                                            form.setValue('contactNumber', '');
                                            form.setValue('department', '');
                                            form.setValue('doctorName', '');
                                            form.setValue('appointmentType', 'NEW');
                                          }
                                          field.onChange(e);
                                        }}
                                        autoComplete="off"
                                    />
                                </FormControl>
                            </PopoverTrigger>
                             <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
                                <Command>
                                    <CommandList>
                                        <CommandEmpty>No patient found. Will register as new.</CommandEmpty>
                                        <CommandGroup>
                                            {filteredPatients.map((patient) => (
                                                <CommandItem
                                                    key={patient.id}
                                                    value={patient.umrno}
                                                    onSelect={() => handlePatientSelect(patient)}
                                                >
                                                    {patient.umrno} - {patient.patientName}
                                                </CommandItem>
                                            ))}
                                        </CommandGroup>
                                    </CommandList>
                                </Command>
                            </PopoverContent>
                        </Popover>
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
                        <Input placeholder="e.g., RAVI KUMAR" {...field} className="pl-10 uppercase" disabled={isPatientSelected} />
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
                        <Input placeholder="e.g., 9876543210" {...field} className="pl-10" disabled={isPatientSelected} />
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
                        <Input placeholder="e.g., ORTHOPEDICS" {...field} className="pl-10 uppercase" />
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
                        <Input placeholder="e.g., DR. NIRMAL" {...field} className="pl-10 uppercase" />
                      </FormControl>
                    </div>
                    <FormMessage />
                  </FormItem>
                )}
              />
                <FormField
                    control={form.control}
                    name="appointmentType"
                    render={({ field }) => (
                        <FormItem className="space-y-3">
                        <FormLabel>Appointment Type</FormLabel>
                        <FormControl>
                            <RadioGroup
                            onValueChange={field.onChange}
                            value={field.value}
                            className="flex space-x-4"
                            disabled={isPatientSelected}
                            >
                            <FormItem className="flex items-center space-x-2 space-y-0">
                                <FormControl>
                                <RadioGroupItem value="NEW" />
                                </FormControl>
                                <FormLabel className="font-normal">New</FormLabel>
                            </FormItem>
                            <FormItem className="flex items-center space-x-2 space-y-0">
                                <FormControl>
                                <RadioGroupItem value="REVIEW" />
                                </FormControl>
                                <FormLabel className="font-normal">Review</FormLabel>
                            </FormItem>
                            </RadioGroup>
                        </FormControl>
                        <FormMessage />
                        </FormItem>
                    )}
                />
            </div>

            <div className="flex justify-end space-x-4 pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={handleClear}
                disabled={isSubmitting}
              >
                <Eraser className="mr-2 h-4 w-4" />
                Clear
              </Button>
              <Button type="submit" disabled={isSubmitting} className="w-48 bg-accent hover:bg-accent/90">
                {isSubmitting ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  'Register / Get Appointment'
                )}
              </Button>
            </div>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}
