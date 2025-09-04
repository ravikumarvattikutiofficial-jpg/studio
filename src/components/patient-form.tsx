
"use client";

import { useState, useRef, useCallback, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  Loader2,
  Phone,
  User,
  Eraser,
  FileText,
  Check,
  ChevronsUpDown,
} from 'lucide-react';
import React from 'react';
import { collection, addDoc, getDocs, query, where, doc, setDoc, Timestamp, startAt, endAt, orderBy, limit } from 'firebase/firestore';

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
import { Badge } from './ui/badge';

const UMR_PREFIX = 'UMRB';

interface PatientFormProps {
    onRegistrationSuccess: () => void;
    patients: Patient[];
}

interface Department {
  id: string; 
  name: string;
}
interface Doctor {
  id: string;
  name: string;
  deptId: string;
}


export function PatientForm({ onRegistrationSuccess, patients = [] }: PatientFormProps) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const { toast } = useToast();
  const [isUmrPopoverOpen, setIsUmrPopoverOpen] = useState(false);
  const [isDepartmentPopoverOpen, setIsDepartmentPopoverOpen] = useState(false);
  const [isDoctorPopoverOpen, setIsDoctorPopoverOpen] = useState(false);

  const [foundPatients, setFoundPatients] = useState<Patient[]>([]);
  const umrInputContainerRef = useRef<HTMLDivElement>(null);
  const [searchValue, setSearchValue] = useState("");
  const [isSearching, setIsSearching] = useState(false);
  const [isPatientDataLoaded, setIsPatientDataLoaded] = useState(false);
  
  const patientSelectedFromPopover = useRef(false);

  const [departments, setDepartments] = useState<Department[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [availableDoctors, setAvailableDoctors] = useState<Doctor[]>([]);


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

  const fetchDepartmentsAndDoctors = useCallback(async () => {
    try {
      const deptSnapshot = await getDocs(query(collection(db, 'departments'), orderBy('name')));
      const depts = deptSnapshot.docs.map(doc => ({ id: doc.id, name: doc.data().name }));
      setDepartments(depts);

      const doctorsSnapshot = await getDocs(query(collection(db, 'doctors'), orderBy('name')));
      const allDocs = doctorsSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Doctor));
      setDoctors(allDocs);
    } catch (error) {
      console.error("Failed to fetch departments or doctors:", error);
      toast({
        variant: 'destructive',
        title: 'Error',
        description: 'Could not load department and doctor data.',
      });
    }
  }, [toast]);

  useEffect(() => {
    fetchDepartmentsAndDoctors();
  }, [fetchDepartmentsAndDoctors]);
  
  const watchedDepartment = form.watch('department');

  useEffect(() => {
    if (watchedDepartment) {
        const filteredDoctors = doctors.filter(
            (doc) => doc.deptId && doc.deptId.toLowerCase() === watchedDepartment.toLowerCase()
        );
        setAvailableDoctors(filteredDoctors);
    } else {
        setAvailableDoctors([]);
    }
    // Reset doctor selection when department changes
    form.setValue('doctorName', '');
  }, [watchedDepartment, doctors, form]);

  const searchPatients = useCallback(async (searchTerm: string) => {
    if (!searchTerm) {
        setFoundPatients([]);
        setIsUmrPopoverOpen(false);
        return;
    }
    setIsSearching(true);
    const fullSearchTerm = UMR_PREFIX + searchTerm;
    const patientsRef = collection(db, "patients");
    
    const q = query(
        patientsRef,
        orderBy("umrno"),
        startAt(fullSearchTerm),
        endAt(fullSearchTerm + '\uf8ff'),
        limit(10)
    );

    try {
        const querySnapshot = await getDocs(q);
        const patientsData = querySnapshot.docs.map(doc => ({
            id: doc.id,
            ...doc.data()
        } as Patient));
        setFoundPatients(patientsData);
        setIsUmrPopoverOpen(patientsData.length > 0);
    } catch (error) {
        console.error("Error searching patients:", error);
        toast({
            variant: "destructive",
            title: "Search Failed",
            description: "Could not perform patient search.",
        });
    } finally {
        setIsSearching(false);
    }
  }, [toast]);


  const handleUmrSearchChange = (value: string) => {
    const numericValue = value.replace(/\D/g, '');
    setSearchValue(numericValue);
    form.setValue('umr_no', numericValue, { shouldValidate: true });
    patientSelectedFromPopover.current = false; 
    if (numericValue) {
        searchPatients(numericValue);
    } else {
        setFoundPatients([]);
        setIsUmrPopoverOpen(false);
    }
  };


  const handlePatientSelect = (patient: Patient) => {
    patientSelectedFromPopover.current = true;
    setIsPatientDataLoaded(true);
    const umrSuffix = patient.umrno.replace(UMR_PREFIX, '');
    form.reset({
      ...form.getValues(),
      umr_no: umrSuffix,
      patientName: patient.patientName,
      contactNumber: patient.contactNumber,
      department: patient.department,
      doctorName: patient.doctorName,
      appointmentType: 'REVIEW',
    });
    setSearchValue(umrSuffix);
    setIsUmrPopoverOpen(false);
    setFoundPatients([]);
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
    setFoundPatients([]);
    setIsUmrPopoverOpen(false);
    setSearchValue("");
    patientSelectedFromPopover.current = false;
    setIsPatientDataLoaded(false);
  };

  const fetchPatientByUmr = useCallback(async (umrSuffix: string) => {
    if (!umrSuffix) return;
    if (patientSelectedFromPopover.current) return;

    const fullUmr = UMR_PREFIX + umrSuffix;
    const q = query(collection(db, "patients"), where("umrno", "==", fullUmr), limit(1));
    
    try {
        const querySnapshot = await getDocs(q);
        if (!querySnapshot.empty) {
            const patientDoc = querySnapshot.docs[0];
            const patientData = { id: patientDoc.id, ...patientDoc.data() } as Patient;
            handlePatientSelect(patientData);
            toast({
                title: "Patient Found",
                description: `Details for ${patientData.patientName} have been loaded. Please verify and proceed.`,
            });
        } else {
            setIsPatientDataLoaded(false);
            form.reset({
                ...form.getValues(),
                patientName: '',
                contactNumber: '',
                department: '',
                doctorName: '',
                appointmentType: 'NEW',
            });
            toast({
                variant: 'default',
                title: "New Patient Registration",
                description: `No patient found with UMR No. ${fullUmr}. Please fill in the details.`,
            });
        }
    } catch (error) {
        console.error("Error fetching patient by UMR:", error);
        toast({
            variant: "destructive",
            title: "Error",
            description: "Failed to fetch patient details.",
        });
    }
  }, [toast, form]);


  const handleUmrBlur = () => {
    if (!patientSelectedFromPopover.current && searchValue) {
        fetchPatientByUmr(searchValue);
    }
    setTimeout(() => {
        setIsUmrPopoverOpen(false);
    }, 150);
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
      
      await addDoc(collection(db, "patients"), patientData);

      toast({
        title: 'Appointment Scheduled',
        description: `Appointment successfully scheduled for ${data.patientName}.`,
      });
      
      handleClear();
      onRegistrationSuccess();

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

  const newCount = patients.filter(p => p.appointmentType === 'NEW').length;
  const reviewCount = patients.filter(p => p.appointmentType === 'REVIEW').length;
  
  return (
    <Card className="max-w-3xl mx-auto shadow-lg">
      <CardHeader>
        <div className="flex justify-between items-start">
            <div>
                <CardTitle className="text-2xl font-headline">New Appointment</CardTitle>
                <CardDescription>Fill in the details below to schedule a new or review appointment.</CardDescription>
            </div>
            <div className="flex gap-2">
                <Badge variant="default">New: {newCount}</Badge>
                <Badge variant="secondary">Review: {reviewCount}</Badge>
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
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>UMR Number</FormLabel>
                    <Popover open={isUmrPopoverOpen} onOpenChange={setIsUmrPopoverOpen}>
                      <PopoverTrigger asChild>
                        <div ref={umrInputContainerRef} className="relative flex items-center">
                          <FileText className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
                           <span className="pl-10 pr-2 text-muted-foreground font-medium">{UMR_PREFIX}</span>
                           <FormControl>
                            <Input
                              placeholder="Enter number to search..."
                              className="uppercase pl-0"
                              value={searchValue}
                              onChange={(e) => handleUmrSearchChange(e.target.value)}
                              onBlur={handleUmrBlur}
                              autoComplete="off"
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
                            {isSearching ? (
                                <div className="p-2 text-sm text-center">Searching...</div>
                            ) : (
                                <>
                                    {foundPatients.length === 0 && searchValue ? (
                                        <CommandEmpty>No patient found. Registering as new.</CommandEmpty>
                                    ) : (
                                       <CommandEmpty>Type a UMR number to search.</CommandEmpty>
                                    )}
                                    <CommandGroup>
                                    {foundPatients.map((patient) => (
                                        <CommandItem
                                        key={patient.id}
                                        value={patient.umrno}
                                        onSelect={() => handlePatientSelect(patient)}
                                        >
                                        {patient.umrno} - {patient.patientName}
                                        </CommandItem>
                                    ))}
                                    </CommandGroup>
                                </>
                            )}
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
                          className={cn(
                            "pl-10 uppercase",
                            isPatientDataLoaded && "font-bold text-foreground"
                          )}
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
                          className={cn(
                            "pl-10",
                            isPatientDataLoaded && "font-bold text-foreground"
                          )}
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
                  <FormItem className="flex flex-col">
                    <FormLabel>Department</FormLabel>
                    <Popover open={isDepartmentPopoverOpen} onOpenChange={setIsDepartmentPopoverOpen}>
                        <PopoverTrigger asChild>
                        <FormControl>
                            <Button
                            variant="outline"
                            role="combobox"
                            className={cn(
                                "w-full justify-between",
                                !field.value && "text-muted-foreground"
                            )}
                            >
                            {field.value || "Select Department"}
                            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                            </Button>
                        </FormControl>
                        </PopoverTrigger>
                        <PopoverContent className="w-full p-0">
                        <Command>
                            <CommandInput placeholder="Search department..." />
                            <CommandEmpty>No department found.</CommandEmpty>
                            <CommandList>
                                <CommandGroup>
                                    {departments.map((department) => (
                                    <CommandItem
                                        value={department.name}
                                        key={department.id}
                                        onSelect={() => {
                                            form.setValue("department", department.name)
                                            setIsDepartmentPopoverOpen(false)
                                        }}
                                    >
                                        <Check
                                            className={cn(
                                                "mr-2 h-4 w-4",
                                                department.name === field.value ? "opacity-100" : "opacity-0"
                                            )}
                                        />
                                        {department.name}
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
                name="doctorName"
                render={({ field }) => (
                  <FormItem className="flex flex-col">
                    <FormLabel>Doctor's Name</FormLabel>
                     <Popover open={isDoctorPopoverOpen} onOpenChange={setIsDoctorPopoverOpen}>
                        <PopoverTrigger asChild>
                        <FormControl>
                            <Button
                            variant="outline"
                            role="combobox"
                            disabled={!watchedDepartment}
                            className={cn(
                                "w-full justify-between",
                                !field.value && "text-muted-foreground"
                            )}
                            >
                            {field.value || "Select Doctor"}
                            <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                            </Button>
                        </FormControl>
                        </PopoverTrigger>
                        <PopoverContent className="w-full p-0">
                        <Command>
                            <CommandInput placeholder="Search doctor..." />
                            <CommandEmpty>No doctor found for this department.</CommandEmpty>
                            <CommandList>
                                <CommandGroup>
                                    {availableDoctors.map((doctor) => (
                                    <CommandItem
                                        value={doctor.name}
                                        key={doctor.id}
                                        onSelect={() => {
                                            form.setValue("doctorName", doctor.name)
                                            setIsDoctorPopoverOpen(false)
                                        }}
                                    >
                                        <Check
                                            className={cn(
                                                "mr-2 h-4 w-4",
                                                doctor.name === field.value ? "opacity-100" : "opacity-0"
                                            )}
                                        />
                                        {doctor.name}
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
                    name="appointmentType"
                    render={({ field }) => (
                        <FormItem className="space-y-3">
                        <FormLabel>Appointment Type</FormLabel>
                        <FormControl>
                            <RadioGroup
                            onValueChange={field.onChange}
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
                  'Get Appointment'
                )}
              </Button>
            </div>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}
