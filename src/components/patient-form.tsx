
"use client";

import { useState, useRef, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Building,
  Loader2,
  Phone,
  Stethoscope,
  User,
  Eraser,
  FileText,
} from 'lucide-react';
import React from 'react';
import { isToday } from 'date-fns';
import { collection, addDoc, getDocs, query, where, doc, setDoc, Timestamp, orderBy } from 'firebase/firestore';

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
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from './ui/command';
import { RadioGroup, RadioGroupItem } from './ui/radio-group';
import { cn } from '@/lib/utils';
import { db } from '@/lib/firebase';

interface PatientFormProps {
  onRegisterSuccess: (patient: DocumentReference) => void;
  allPatientsFetcher: () => Promise<Patient[]>;
}

const UMR_PREFIX = 'UMRB';

export function PatientForm({ onRegisterSuccess, allPatientsFetcher }: PatientFormProps) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { toast } = useToast();
  const [isPopoverOpen, setIsPopoverOpen] = useState(false);
  const [allPatients, setAllPatients] = useState<Patient[]>([]);
  const [filteredPatients, setFilteredPatients] = useState<Patient[]>([]);
  const umrInputContainerRef = useRef<HTMLDivElement>(null);
  const [searchValue, setSearchValue] = useState("");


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
  
  useEffect(() => {
    allPatientsFetcher().then(setAllPatients);
  },[allPatientsFetcher])

  const appointmentType = form.watch('appointmentType');
  const umrValue = form.watch('umr_no');
  
  useEffect(() => {
    if (appointmentType === 'REVIEW') {
      const fullUmr = UMR_PREFIX + umrValue;
      const selectedPatient = allPatients.find(p => p.umrno === fullUmr);
      if (!selectedPatient || (selectedPatient.patientName.toUpperCase() !== form.getValues('patientName').toUpperCase())) {
         form.reset({
            umr_no: umrValue,
            patientName: '',
            contactNumber: '',
            department: '',
            doctorName: '',
            appointmentType: 'NEW'
         });
         setSearchValue(umrValue);
      }
    }
  }, [umrValue, appointmentType, allPatients, form]);

  const handleUmrSearchChange = (value: string) => {
    const numericValue = value.replace(/\D/g, '');
    setSearchValue(numericValue);
    form.setValue('umr_no', numericValue, { shouldValidate: true });
    
    if (numericValue) {
      const fullSearchTerm = UMR_PREFIX + numericValue;
      const results = allPatients.filter(p =>
        p.umrno.toUpperCase().includes(fullSearchTerm.toUpperCase())
      ).slice(0, 10);
      setFilteredPatients(results);
      setIsPopoverOpen(results.length > 0);
    } else {
      setFilteredPatients([]);
      setIsPopoverOpen(false);
      // Clear fields if search is cleared
      form.setValue('patientName', '');
      form.setValue('contactNumber', '');
      form.setValue('appointmentType', 'NEW');
    }
  };


  const handlePatientSelect = (patient: Patient) => {
    const umrSuffix = patient.umrno.replace(UMR_PREFIX, '');
    form.reset({
      umr_no: umrSuffix,
      patientName: patient.patientName,
      contactNumber: patient.contactNumber,
      department: '',
      doctorName: '',
      appointmentType: 'REVIEW'
    });
    setSearchValue(umrSuffix);
    setIsPopoverOpen(false);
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
    setFilteredPatients([]);
    setIsPopoverOpen(false);
    setSearchValue("");
  };

  const handleUmrBlur = () => {
    const umrno = searchValue.toUpperCase();
    form.setValue('umr_no', umrno, { shouldValidate: true });

    if (!umrno) return;

    const fullUmr = UMR_PREFIX + umrno;
    const patient = allPatients.find(p => p.umrno === fullUmr);
    if (patient) {
      handlePatientSelect(patient);
    }
  };

  async function onSubmit(data: PatientFormData) {
    setIsSubmitting(true);
    try {
      const umrno = UMR_PREFIX + data.umr_no.toUpperCase();
      
      const patientData = {
        patientName: data.patientName.toUpperCase(),
        contactNumber: data.contactNumber,
        department: data.department.toUpperCase(),
        doctorName: data.doctorName.toUpperCase(),
        appointmentType: data.appointmentType,
        registeredAt: Timestamp.now(),
        status: 'PENDING' as const,
        umrno: umrno,
      };

      const patientsRef = collection(db, "patients");
      const q = query(patientsRef, where("umrno", "==", umrno));
      const querySnapshot = await getDocs(q);
      
      if (!querySnapshot.empty && data.appointmentType === 'REVIEW') {
         const patientDoc = querySnapshot.docs[0];
         await setDoc(doc(db, "patients", patientDoc.id), patientData);
         toast({
          title: 'Appointment Scheduled',
          description: `Appointment successfully scheduled for existing patient ${data.patientName}.`,
        });
      } else {
        const newPatientRef = doc(collection(db, "patients"));
        await setDoc(newPatientRef, { id: newPatientRef.id, ...patientData });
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
  
  const newAppointmentsCount = 0; // Replace with Firestore logic if needed
  const reviewAppointmentsCount = 0; // Replace with Firestore logic if needed

  return (
    <Card className="max-w-3xl mx-auto shadow-lg">
      <CardHeader>
        <div className="flex flex-col sm:flex-row justify-between items-start gap-4">
            <div>
                <CardTitle className="text-2xl font-headline">New Appointment</CardTitle>
                <CardDescription>Fill in the details below to schedule an appointment.</CardDescription>
            </div>
            <div className="text-left sm:text-right flex-shrink-0">
                 <p className="text-sm font-medium text-muted-foreground">Today's Total</p>
                 <p className="text-lg font-bold">
                    <span className="text-primary">{newAppointmentsCount}</span> New | <span className="text-accent">{reviewAppointmentsCount}</span> Review
                </p>
            </div>
        </div>
      </CardHeader>
      <CardContent>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
               <FormField
                control={form.control}
                name="umr_no"
                render={() => (
                  <FormItem>
                    <FormLabel>UMR Number</FormLabel>
                    <Popover open={isPopoverOpen} onOpenChange={setIsPopoverOpen}>
                      <PopoverTrigger asChild>
                        <div ref={umrInputContainerRef} className="relative flex items-center">
                          <FileText className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
                           <span className="pl-10 pr-2 text-muted-foreground font-medium">{UMR_PREFIX}</span>
                           <FormControl>
                            <Input
                              placeholder="Enter number"
                              className="uppercase pl-0"
                              value={searchValue}
                              onChange={(e) => handleUmrSearchChange(e.target.value)}
                              onBlur={handleUmrBlur}
                            />
                          </FormControl>
                        </div>
                      </PopoverTrigger>
                      <PopoverContent 
                        className="p-0"
                        style={{ width: umrInputContainerRef.current?.offsetWidth }}
                        onOpenAutoFocus={(e) => e.preventDefault()}
                        align="start"
                      >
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
                        <Input 
                          placeholder="e.g., RAVI KUMAR" 
                          {...field} 
                          className={cn("pl-10 uppercase", {
                            'font-bold text-black': appointmentType === 'REVIEW'
                          })}
                          disabled={appointmentType === 'REVIEW'}
                        />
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
                        <Input 
                          placeholder="e.g., 9876543210" 
                          {...field} 
                          className={cn("pl-10", {
                            'font-bold text-black': appointmentType === 'REVIEW'
                          })}
                          disabled={appointmentType === 'REVIEW'}
                        />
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
                            onValueChange={(value) => {
                                field.onChange(value);
                                if (value === 'NEW') {
                                    handleClear();
                                }
                            }}
                            value={field.value}
                            className="flex space-x-4"
                            >
                            <FormItem className="flex items-center space-x-2 space-y-0">
                                <FormControl>
                                <RadioGroupItem value="NEW" />
                                </FormControl>
                                <FormLabel className="font-normal">New</FormLabel>
                            </FormItem>
                            <FormItem className="flex items-center space-x-2 space-y-0">
                                <FormControl>
                                <RadioGroupItem value="REVIEW" disabled={appointmentType !== 'REVIEW'} />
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

            <div className="flex flex-col sm:flex-row justify-end space-y-2 sm:space-y-0 sm:space-x-4 pt-4">
              <Button
                type="button"
                variant="outline"
                onClick={handleClear}
                disabled={isSubmitting}
                className="w-full sm:w-auto"
              >
                <Eraser className="mr-2 h-4 w-4" />
                Clear
              </Button>
              <Button type="submit" disabled={isSubmitting} className="w-full sm:w-48 bg-accent hover:bg-accent/90">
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
