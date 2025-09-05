
"use client";

import { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Stethoscope, CheckCircle2, Loader2, User, Upload, FlaskConical, Atom, Pill, Camera, CalendarIcon, Hospital, Scissors, Eye, AlertTriangle, Info } from "lucide-react";
import type { Patient } from '@/lib/types';
import { format, startOfDay, endOfDay } from 'date-fns';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { db } from '@/lib/firebase';
import { collection, query, where, doc, updateDoc, Timestamp, getDocs, orderBy } from 'firebase/firestore';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import Image from 'next/image';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogFooter } from '@/components/ui/dialog';
import { useCamera } from '@/hooks/use-camera';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { cn } from '@/lib/utils';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';


interface Doctor {
    id: string;
    name: string;
    department: string;
    patients: Patient[];
}

interface Department {
    id: string;
    name: string;
    doctors: Doctor[];
    completedCount: number;
    pendingCount: number;
    reviewPendingCount: number;
}

const RADIOLOGY_TESTS = ["CT", "X-RAY", "PET-CT", "MRI", "ULTRASOUND"];

export default function DoctorPage() {
    const [departments, setDepartments] = useState<Department[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [currentDate, setCurrentDate] = useState('');
    const [patientNotes, setPatientNotes] = useState<Record<string, Partial<Patient>>>({});
    const [isCameraDialogOpen, setIsCameraDialogOpen] = useState(false);
    const [activePhotoSlot, setActivePhotoSlot] = useState<0 | 1 | null>(null);
    const [previewImage, setPreviewImage] = useState<string | null>(null);
    
    const { toast } = useToast();
    const { videoRef, takePhoto, photo, clearPhoto, hasCameraPermission, stopStream } = useCamera();

    useEffect(() => {
        setCurrentDate(format(new Date(), 'MMMM dd, yyyy'));
    }, []);

    const fetchData = useCallback(async () => {
        setIsLoading(true);
        try {
            const todayStart = Timestamp.fromDate(startOfDay(new Date()));
            const todayEnd = Timestamp.fromDate(endOfDay(new Date()));

            const deptQuery = query(collection(db, 'departments'), orderBy('name'));
            const doctorQuery = query(collection(db, 'doctors'), orderBy('name'));
            const patientQuery = query(
                collection(db, "patients"),
                where("registeredAt", ">=", todayStart),
                where("registeredAt", "<=", todayEnd)
            );

            const [deptSnapshot, doctorSnapshot, patientSnapshot] = await Promise.all([
                getDocs(deptQuery),
                getDocs(doctorQuery),
                getDocs(patientQuery)
            ]);
            
            const allPatients = patientSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Patient));
            const allDoctors = doctorSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Omit<Doctor, 'patients'>));

            const patientsByDoctor: Record<string, Patient[]> = {};
            allPatients.forEach(p => {
                const doctorName = p.doctorName.toUpperCase();
                if (!patientsByDoctor[doctorName]) {
                    patientsByDoctor[doctorName] = [];
                }
                patientsByDoctor[doctorName].push(p);
            });

            const depts: Department[] = deptSnapshot.docs.map(deptDoc => {
                const deptName = deptDoc.data().name.toUpperCase();
                let completedCount = 0;
                let pendingCount = 0;
                let reviewPendingCount = 0;

                const doctorsInDept = allDoctors
                    .filter(d => d.department.toUpperCase() === deptName)
                    .map(d => {
                        const doctorPatients = (patientsByDoctor[d.name.toUpperCase()] || []).sort((a,b) => a.patientName.localeCompare(b.patientName));
                        return {
                            ...d,
                            patients: doctorPatients
                        }
                    });

                const allDeptPatients = doctorsInDept.flatMap(d => d.patients);
                 allDeptPatients.forEach(p => {
                    if (p.status === 'PENDING' && p.reviewPending) reviewPendingCount++;
                    else if (p.status === 'PENDING') pendingCount++;
                });

                completedCount = allDeptPatients.filter(p => p.status === 'COMPLETED').length;

                return { id: deptDoc.id, name: deptName, doctors: doctorsInDept, completedCount, pendingCount, reviewPendingCount };
            }).filter(d => (d.completedCount + d.pendingCount + d.reviewPendingCount) > 0);

            setDepartments(depts);
        } catch (error) {
            console.error("Failed to load data:", error);
            toast({ variant: 'destructive', title: 'Error', description: 'Failed to load rota. Check connection and Firestore rules.' });
        } finally {
            setIsLoading(false);
        }
    }, [toast]);

    useEffect(() => {
        fetchData();
    }, [fetchData]);
    
    const handleNoteChange = <K extends keyof Patient>(patientId: string, field: K, value: Patient[K]) => {
        setPatientNotes(prev => ({
            ...prev,
            [patientId]: {
                ...prev[patientId],
                [field]: value
            }
        }));
    };
    
    const handlePhotoChange = (patientId: string, slot: 0 | 1, dataUrl: string | null) => {
        setPatientNotes(prev => {
            const currentImages = prev[patientId]?.prescriptionImages || [null, null];
            const newImages = [...currentImages];
            newImages[slot] = dataUrl;
            return {
                ...prev,
                [patientId]: {
                    ...prev[patientId],
                    prescriptionImages: newImages
                }
            };
        });
    };

    const handleRadiologyTestChange = (patientId: string, test: string, checked: boolean) => {
        setPatientNotes(prev => {
            const currentRadiology = (prev[patientId]?.radiology || { tests: [], plan: null }) as Patient['radiology'];
            const newTests = checked 
                ? [...(currentRadiology?.tests || []), test] 
                : (currentRadiology?.tests || []).filter(t => t !== test);
            
            return {
                ...prev,
                [patientId]: {
                    ...prev[patientId],
                    radiology: { ...currentRadiology, tests: newTests }
                }
            };
        });
    };

    const handlePlanChange = <K extends 'radiology' | 'medicalAdmission' | 'surgicalAdmission' | 'labTests'>(
        patientId: string,
        field: K,
        subField: 'status' | 'date',
        value: 'IMMEDIATE' | 'PLANNED' | Date | undefined | null
    ) => {
        setPatientNotes(prev => {
            const currentFieldData = prev[patientId]?.[field];
            let planObject: any = {};
            if(field === 'radiology') {
                planObject = (currentFieldData as Patient['radiology'])?.plan || { status: 'IMMEDIATE', date: null };
            } else if (field === 'labTests' && (currentFieldData as Patient['labTests'])?.plan) {
                 planObject = (currentFieldData as Patient['labTests'])!.plan;
            } else {
                 planObject = currentFieldData || { status: 'IMMEDIATE', date: null };
            }

            if (subField === 'status' && (value === 'IMMEDIATE' || value === 'PLANNED')) {
                planObject.status = value;
                if (value === 'IMMEDIATE') {
                    planObject.date = null;
                }
            } else if (subField === 'date') {
                planObject.date = value;
            }

            if (field === 'radiology') {
                const currentRadiology = (prev[patientId]?.radiology || { tests: [], plan: null }) as Patient['radiology'];
                return {
                     ...prev,
                    [patientId]: {
                        ...prev[patientId],
                        radiology: { ...currentRadiology, plan: planObject }
                    }
                };
            }
             if (field === 'labTests') {
                 const currentLabTests = (prev[patientId]?.labTests || { plan: null });
                return {
                     ...prev,
                    [patientId]: {
                        ...prev[patientId],
                        labTests: { ...currentLabTests, plan: planObject }
                    }
                };
            }
            
            return {
                ...prev,
                [patientId]: {
                    ...prev[patientId],
                    [field]: planObject
                }
            };
        });
    };
    
    useEffect(() => {
        if (photo && activePhotoSlot !== null) {
            const currentPatientId = document.body.dataset.activePatient;
            if (currentPatientId) {
                handlePhotoChange(currentPatientId, activePhotoSlot, photo);
                setIsCameraDialogOpen(false);
                clearPhoto(); 
            }
        }
    }, [photo, clearPhoto, activePhotoSlot]);

    const handleSave = async (patientId: string) => {
        const patientNotesForId = patientNotes[patientId];
        if (!patientNotesForId) {
            toast({ variant: "destructive", title: "No Changes", description: "No changes to save."});
            return;
        }

        let finalPatientData: Partial<Patient> = { ...patientNotesForId };

        const hasPendingLab = !!finalPatientData?.labTests?.plan;
        const hasPendingRadiology = !!finalPatientData?.radiology?.tests && finalPatientData.radiology.tests.length > 0;
        const hasPendingAdmission = !!finalPatientData?.medicalAdmission || !!finalPatientData?.surgicalAdmission;
        
        let newStatus: 'COMPLETED' | 'PENDING' = 'COMPLETED';
        
        if (hasPendingLab || hasPendingRadiology || hasPendingAdmission) {
            newStatus = 'PENDING';
            if(hasPendingLab) finalPatientData.labTests = { ...finalPatientData.labTests!, status: 'REQUESTED'};
            if(hasPendingRadiology) finalPatientData.radiology = { ...finalPatientData.radiology!, plan: {...finalPatientData.radiology!.plan!, status: 'REQUESTED'}};
            if(finalPatientData?.medicalAdmission) finalPatientData.medicalAdmission = { ...finalPatientData.medicalAdmission, status: 'REQUESTED'};
            if(finalPatientData?.surgicalAdmission) finalPatientData.surgicalAdmission = { ...finalPatientData.surgicalAdmission, status: 'REQUESTED'};
        }
        
        finalPatientData.status = newStatus;
        finalPatientData.doctorHasSaved = true;
        // The doctor's view should not set reviewPending. This is done by lab/radiology.
        // finalPatientData.reviewPending = newStatus === 'PENDING';

        const patientRef = doc(db, "patients", patientId);
        try {
            await updateDoc(patientRef, finalPatientData);
            toast({ title: 'Success', description: 'Patient record updated successfully.' });
            fetchData(); 
        } catch (error) {
            console.error("Failed to update patient record:", error);
            toast({ variant: 'destructive', title: 'Error', description: 'Failed to save patient record.' });
        }
    };
    
     const handleMarkCompleted = async (patientId: string) => {
        const patientRef = doc(db, 'patients', patientId);
        try {
            await updateDoc(patientRef, {
                status: 'COMPLETED',
                reviewPending: false
            });
            toast({ title: 'Success', description: 'Patient review completed.' });
            fetchData();
        } catch (error) {
            console.error('Failed to mark as completed:', error);
            toast({ variant: 'destructive', title: 'Error', description: 'Could not update patient status.' });
        }
    };
    
    const areAllTestsCompleted = (patient: Patient): { allDone: boolean; pendingTests: string[] } => {
        const pendingTests: string[] = [];

        if (patient.labTests?.status === 'REQUESTED') {
            pendingTests.push('Lab Tests');
        }
        if (patient.radiology?.plan?.status === 'REQUESTED') {
            pendingTests.push('Radiology');
        }
        if (patient.medicalAdmission?.status === 'REQUESTED') {
            pendingTests.push('Medical Admission');
        }
        if (patient.surgicalAdmission?.status === 'REQUESTED') {
            pendingTests.push('Surgical Admission');
        }
        
        return { allDone: pendingTests.length === 0, pendingTests };
    };

    const initializeNotes = (patient: Patient) => {
      if (!patientNotes[patient.id]) {
        setPatientNotes(prev => ({
          ...prev,
          [patient.id]: {
            pharmacy: patient.pharmacy || false,
            labTests: patient.labTests || { status: null, plan: null },
            prescriptionImages: patient.prescriptionImages || [null, null],
            radiology: patient.radiology || { tests: [], plan: null },
            medicalAdmission: patient.medicalAdmission || null,
            surgicalAdmission: patient.surgicalAdmission || null,
            status: patient.status
          }
        }))
      }
    };
    
    const openCameraForPatient = (patientId: string, slot: 0 | 1) => {
        document.body.dataset.activePatient = patientId;
        setActivePhotoSlot(slot);
        clearPhoto();
        setIsCameraDialogOpen(true);
    };

    const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>, patientId: string, slot: 0 | 1) => {
        const file = e.target.files?.[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = (event) => {
                const dataUrl = event.target?.result as string;
                handlePhotoChange(patientId, slot, dataUrl);
            };
            reader.readAsDataURL(file);
        }
    };

    const handleCameraDialogChange = (open: boolean) => {
        setIsCameraDialogOpen(open);
        if (!open) {
            stopStream();
            clearPhoto();
            setActivePhotoSlot(null);
        }
    };

    if (isLoading) {
        return (
            <div className="flex flex-col items-center justify-center gap-4 py-16 text-muted-foreground">
                <Loader2 className="w-10 h-10 animate-spin text-primary" />
                <p>Loading today's rota...</p>
            </div>
        );
    }
    
    if (departments.length === 0) {
      return (
         <div className="space-y-6">
             <Card className="shadow-lg">
                <CardHeader>
                    <CardTitle className="flex items-center gap-3 text-xl font-headline">
                        <Stethoscope className="w-7 h-7 text-primary" />
                        Doctor's Rota
                    </CardTitle>
                    {currentDate && <CardDescription className="text-xs">{currentDate}</CardDescription>}
                </CardHeader>
            </Card>
            <Card className="shadow-lg">
              <CardHeader>
                <CardTitle>No Appointments</CardTitle>
                <CardDescription>{currentDate}</CardDescription>
              </CardHeader>
              <CardContent className="text-center py-12">
                <p className="text-muted-foreground">No patients scheduled for today.</p>
              </CardContent>
            </Card>
        </div>
      );
    }
    
    return (
        <div className="space-y-6">
            <Card className="shadow-lg">
                <CardHeader>
                    <CardTitle className="flex items-center gap-3 text-xl font-headline">
                        <Stethoscope className="w-7 h-7 text-primary" />
                        Doctor's Rota
                    </CardTitle>
                    {currentDate && <CardDescription className="text-xs">{currentDate}</CardDescription>}
                </CardHeader>
            </Card>

            <Accordion type="single" collapsible className="w-full space-y-4">
                {departments.map(dept => (
                     <Card key={dept.id}>
                        <AccordionItem value={dept.id} className="border-b-0">
                            <AccordionTrigger className="p-4 hover:no-underline hover:bg-secondary/50 rounded-t-lg text-lg">
                                <div className="flex justify-between w-full items-center">
                                    <p className="font-semibold text-primary">{dept.name}</p>
                                    <div className="flex gap-2">
                                        <Badge variant="secondary" className="bg-green-100 text-green-800">Completed: {dept.completedCount}</Badge>
                                        <Badge variant="destructive">Pending: {dept.pendingCount}</Badge>
                                        {dept.reviewPendingCount > 0 && <Badge variant="destructive" className="bg-amber-100 text-amber-800">Review: {dept.reviewPendingCount}</Badge>}
                                    </div>
                                </div>
                            </AccordionTrigger>
                            <AccordionContent className="p-4 border-t">
                                <Accordion type="multiple" className="w-full space-y-4">
                                    {dept.doctors.map(doctor => (
                                        <Card key={doctor.id}>
                                            <AccordionItem value={doctor.id} className="border-b-0">
                                                <AccordionTrigger className="p-4 hover:no-underline hover:bg-secondary/50 rounded-t-lg">
                                                    <div className="flex justify-between w-full items-center">
                                                        <p className="font-semibold text-primary">{doctor.name}</p>
                                                        <Badge>{doctor.patients.length} Patient{doctor.patients.length === 1 ? '' : 's'}</Badge>
                                                    </div>
                                                </AccordionTrigger>
                                                <AccordionContent className="p-4 border-t">
                                                    {doctor.patients.map(patient => (
                                                        <Accordion key={patient.id} type="single" collapsible onValueChange={(value) => {
                                                            if (value) initializeNotes(patient);
                                                        }}>
                                                            <Card className="mb-4 shadow-sm" >
                                                            <AccordionItem value={patient.id} className="border-b-0">
                                                                <AccordionTrigger className="p-3 hover:no-underline text-sm font-medium">
                                                                    <div className="flex items-center justify-between w-full">
                                                                        <div className="flex items-center gap-2">
                                                                            <User className="h-4 w-4 text-muted-foreground"/>
                                                                            <span>{patient.patientName} ({patient.umrno})</span>
                                                                            {patient.status === 'COMPLETED' && <Badge variant="secondary" className="bg-green-100 text-green-800">Completed</Badge>}
                                                                            {patient.status === 'PENDING' && patient.reviewPending && <Badge variant="destructive" className="bg-amber-100 text-amber-800">Review Pending</Badge>}
                                                                            {patient.status === 'PENDING' && !patient.reviewPending && <Badge variant="destructive">Pending</Badge>}
                                                                        </div>
                                                                        <Badge variant={patient.appointmentType === 'NEW' ? 'default' : 'secondary'}>{patient.appointmentType}</Badge>
                                                                    </div>
                                                                </AccordionTrigger>
                                                                <AccordionContent className="p-4 border-t bg-secondary/20">
                                                                    {patient.status === 'PENDING' && patient.reviewPending ? (() => {
                                                                         const { allDone, pendingTests } = areAllTestsCompleted(patient);
                                                                         return (
                                                                         <div className="flex flex-col items-center justify-center gap-4 p-4 bg-amber-50 border border-amber-200 rounded-lg">
                                                                            <AlertTriangle className="h-8 w-8 text-amber-500" />
                                                                            <h3 className="text-lg font-semibold">Review Required</h3>
                                                                            {!allDone && (
                                                                                <Alert variant="default" className="bg-white">
                                                                                    <Info className="h-4 w-4" />
                                                                                    <AlertTitle>Tests Pending</AlertTitle>
                                                                                    <AlertDescription>
                                                                                       Cannot complete consultation. Waiting for: {pendingTests.join(', ')}.
                                                                                    </AlertDescription>
                                                                                </Alert>
                                                                            )}
                                                                            <Button size="sm" onClick={() => handleMarkCompleted(patient.id)} disabled={!allDone}>
                                                                                <CheckCircle2 className="mr-2 h-4 w-4" /> Mark as Completed
                                                                            </Button>
                                                                        </div>
                                                                        )
                                                                    })() : patient.status === 'COMPLETED' ? (
                                                                         <div className="flex flex-col items-center justify-center gap-4 p-4 bg-green-50 border border-green-200 rounded-lg">
                                                                            <CheckCircle2 className="h-8 w-8 text-green-600" />
                                                                            <h3 className="text-lg font-semibold">Consultation Completed</h3>
                                                                            <p className="text-sm text-muted-foreground text-center">This patient's consultation for today is finished.</p>
                                                                        </div>
                                                                    ) : (
                                                                    <div className="space-y-6">
                                                                        
                                                                        {/* Prescription */}
                                                                        <div className="space-y-3">
                                                                            <Label className="font-semibold flex items-center gap-2"><Camera className="h-4 w-4" /> Prescription Upload</Label>
                                                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                                                                {[0, 1].map(slot => (
                                                                                    <div key={slot} className="space-y-2">
                                                                                        <p className="text-sm font-medium">Photo {slot + 1}</p>
                                                                                         {patientNotes[patient.id]?.prescriptionImages?.[slot] ? (
                                                                                            <div className="relative w-48 h-48 border rounded-md group">
                                                                                                <Image src={patientNotes[patient.id]?.prescriptionImages?.[slot] as string} alt={`Prescription Preview ${slot+1}`} layout="fill" objectFit="contain" />
                                                                                                <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 flex items-center justify-center gap-2 transition-opacity">
                                                                                                     <Dialog>
                                                                                                        <DialogTrigger asChild>
                                                                                                            <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => setPreviewImage(patientNotes[patient.id]?.prescriptionImages?.[slot] ?? null)}> <Eye className="h-4 w-4" /> </Button>
                                                                                                        </DialogTrigger>
                                                                                                    </Dialog>
                                                                                                    <Button variant="destructive" size="icon" className="h-8 w-8" disabled={patient.doctorHasSaved} onClick={() => handlePhotoChange(patient.id, slot as 0 | 1, null)}>X</Button>
                                                                                                </div>
                                                                                            </div>
                                                                                         ) : (
                                                                                            <div className="flex gap-2 items-center">
                                                                                                <Button variant="outline" size="sm" onClick={() => openCameraForPatient(patient.id, slot as 0 | 1)} disabled={patient.doctorHasSaved}><Camera className="mr-2 h-4 w-4"/> Camera</Button>
                                                                                                <Button asChild variant="outline" size="sm" disabled={patient.doctorHasSaved}>
                                                                                                    <Label htmlFor={`file-upload-${patient.id}-${slot}`}><Upload className="mr-2 h-4 w-4" /> File
                                                                                                    <input id={`file-upload-${patient.id}-${slot}`} type="file" accept="image/*" className="sr-only" onChange={(e) => handleFileSelect(e, patient.id, slot as 0 | 1)} />
                                                                                                    </Label>
                                                                                                </Button>
                                                                                            </div>
                                                                                         )}
                                                                                    </div>
                                                                                ))}
                                                                            </div>
                                                                        </div>

                                                                        {/* Pharmacy */}
                                                                        <div className="space-y-3">
                                                                            <div className="flex items-center gap-2">
                                                                                <Checkbox 
                                                                                    id={`${patient.id}-pharmacy`} 
                                                                                    checked={patientNotes[patient.id]?.pharmacy}
                                                                                    onCheckedChange={(checked) => handleNoteChange(patient.id, 'pharmacy', !!checked)}
                                                                                    disabled={patient.doctorHasSaved}
                                                                                />
                                                                                <Label htmlFor={`${patient.id}-pharmacy`} className="text-sm font-semibold flex items-center gap-2"><Pill className="h-4 w-4" /> Issue from Pharmacy</Label>
                                                                            </div>
                                                                        </div>
                                                                        
                                                                        {/* Lab Tests */}
                                                                         <div className="space-y-3">
                                                                             <Label className="font-semibold flex items-center gap-2"><FlaskConical className="h-4 w-4" /> Lab Tests</Label>
                                                                             <div className="flex items-center gap-2">
                                                                                  <Checkbox 
                                                                                        id={`${patient.id}-labTests`} 
                                                                                        checked={!!patientNotes[patient.id]?.labTests?.plan}
                                                                                        onCheckedChange={(checked) => handleNoteChange(patient.id, 'labTests', checked ? { status: null, plan: { status: 'IMMEDIATE', date: null } } : { status: null, plan: null })}
                                                                                        disabled={patient.doctorHasSaved}
                                                                                    />
                                                                                    <Label htmlFor={`${patient.id}-labTests`} className="text-sm font-normal">Requires Lab Tests</Label>
                                                                             </div>
                                                                             {!!patientNotes[patient.id]?.labTests?.plan && (
                                                                                <div className="pt-2 pl-4">
                                                                                    <RadioGroup
                                                                                        value={(patientNotes[patient.id]?.labTests?.plan as any)?.status || 'IMMEDIATE'}
                                                                                        onValueChange={(value) => handlePlanChange(patient.id, 'labTests', 'status', value as 'IMMEDIATE' | 'PLANNED')}
                                                                                        className="flex gap-4"
                                                                                        disabled={patient.doctorHasSaved}
                                                                                    >
                                                                                        <div className="flex items-center space-x-2">
                                                                                            <RadioGroupItem value="IMMEDIATE" id={`${patient.id}-lab-immediate`} />
                                                                                            <Label htmlFor={`${patient.id}-lab-immediate`}>Immediate</Label>
                                                                                        </div>
                                                                                        <div className="flex items-center space-x-2">
                                                                                            <RadioGroupItem value="PLANNED" id={`${patient.id}-lab-planned`} />
                                                                                            <Label htmlFor={`${patient.id}-lab-planned`}>Planned</Label>
                                                                                        </div>
                                                                                    </RadioGroup>
                                                                                    {(patientNotes[patient.id]?.labTests?.plan as any)?.status === 'PLANNED' && (
                                                                                        <Popover>
                                                                                            <PopoverTrigger asChild>
                                                                                                <Button
                                                                                                    variant={"outline"}
                                                                                                    className={cn("w-[240px] pl-3 text-left font-normal mt-2", !(patientNotes[patient.id]?.labTests as any)?.plan?.date && "text-muted-foreground")}
                                                                                                    disabled={patient.doctorHasSaved}
                                                                                                >
                                                                                                    {(patientNotes[patient.id]?.labTests as any)?.plan?.date ? (
                                                                                                        format(new Date((patientNotes[patient.id]?.labTests as any)?.plan?.date as any), "PPP")
                                                                                                    ) : (
                                                                                                        <span>Pick a date</span>
                                                                                                    )}
                                                                                                    <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                                                                                                </Button>
                                                                                            </PopoverTrigger>
                                                                                            <PopoverContent className="w-auto p-0" align="start">
                                                                                                <Calendar
                                                                                                    mode="single"
                                                                                                    selected={(patientNotes[patient.id]?.labTests as any)?.plan?.date ? new Date((patientNotes[patient.id]?.labTests as any)?.plan?.date as any) : undefined}
                                                                                                    onSelect={(date) => handlePlanChange(patient.id, 'labTests', 'date', date)}
                                                                                                    disabled={(date) => date < new Date() || patient.doctorHasSaved}
                                                                                                    initialFocus
                                                                                                />
                                                                                            </PopoverContent>
                                                                                        </Popover>
                                                                                    )}
                                                                                </div>
                                                                            )}
                                                                        </div>

                                                                         {/* Radiology */}
                                                                         <div className="space-y-3">
                                                                                <Label className="font-semibold flex items-center gap-2"><Atom className="h-4 w-4" /> Radiology</Label>
                                                                                <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                                                                                    {RADIOLOGY_TESTS.map(test => (
                                                                                        <div key={test} className="flex items-center gap-2">
                                                                                            <Checkbox 
                                                                                                id={`${patient.id}-radiology-${test}`} 
                                                                                                checked={(patientNotes[patient.id]?.radiology?.tests || []).includes(test)}
                                                                                                onCheckedChange={(checked) => handleRadiologyTestChange(patient.id, test, !!checked)}
                                                                                                disabled={patient.doctorHasSaved}
                                                                                            />
                                                                                            <Label htmlFor={`${patient.id}-radiology-${test}`} className="text-sm font-normal">{test}</Label>
                                                                                        </div>
                                                                                    ))}
                                                                                </div>
                                                                                {((patientNotes[patient.id]?.radiology?.tests || []).length > 0) && (
                                                                                    <div className="pt-2 pl-4">
                                                                                        <RadioGroup
                                                                                            value={(patientNotes[patient.id]?.radiology?.plan as any)?.status || 'IMMEDIATE'}
                                                                                            onValueChange={(value) => handlePlanChange(patient.id, 'radiology', 'status', value as 'IMMEDIATE' | 'PLANNED')}
                                                                                            className="flex gap-4"
                                                                                            disabled={patient.doctorHasSaved}
                                                                                        >
                                                                                            <div className="flex items-center space-x-2">
                                                                                                <RadioGroupItem value="IMMEDIATE" id={`${patient.id}-radiology-immediate`} />
                                                                                                <Label htmlFor={`${patient.id}-radiology-immediate`}>Immediate</Label>
                                                                                            </div>
                                                                                            <div className="flex items-center space-x-2">
                                                                                                <RadioGroupItem value="PLANNED" id={`${patient.id}-radiology-planned`} />
                                                                                                <Label htmlFor={`${patient.id}-radiology-planned`}>Planned</Label>
                                                                                            </div>
                                                                                        </RadioGroup>
                                                                                        {(patientNotes[patient.id]?.radiology?.plan as any)?.status === 'PLANNED' && (
                                                                                            <Popover>
                                                                                                <PopoverTrigger asChild>
                                                                                                    <Button
                                                                                                        variant={"outline"}
                                                                                                        className={cn("w-[240px] pl-3 text-left font-normal mt-2", !(patientNotes[patient.id]?.radiology as any)?.plan?.date && "text-muted-foreground")}
                                                                                                        disabled={patient.doctorHasSaved}
                                                                                                    >
                                                                                                        {(patientNotes[patient.id]?.radiology as any)?.plan?.date ? (
                                                                                                            format(new Date((patientNotes[patient.id]?.radiology as any)?.plan?.date as any), "PPP")
                                                                                                        ) : (
                                                                                                            <span>Pick a date</span>
                                                                                                        )}
                                                                                                        <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                                                                                                    </Button>
                                                                                                </PopoverTrigger>
                                                                                                <PopoverContent className="w-auto p-0" align="start">
                                                                                                    <Calendar
                                                                                                        mode="single"
                                                                                                        selected={(patientNotes[patient.id]?.radiology as any)?.plan?.date ? new Date((patientNotes[patient.id]?.radiology as any)?.plan?.date as any) : undefined}
                                                                                                        onSelect={(date) => handlePlanChange(patient.id, 'radiology', 'date', date)}
                                                                                                        disabled={(date) => date < new Date() || patient.doctorHasSaved}
                                                                                                        initialFocus
                                                                                                    />
                                                                                                </PopoverContent>
                                                                                            </Popover>
                                                                                        )}
                                                                                    </div>
                                                                                )}
                                                                        </div>


                                                                        {[
                                                                            { id: 'medicalAdmission', title: 'Medical Admission', icon: Hospital, field: 'medicalAdmission' as const },
                                                                            { id: 'surgicalAdmission', title: 'Surgical Admission', icon: Scissors, field: 'surgicalAdmission' as const },
                                                                        ].map(plan => (
                                                                            <div key={plan.id} className="space-y-3">
                                                                                <Label className="font-semibold flex items-center gap-2"><plan.icon className="h-4 w-4" /> {plan.title}</Label>
                                                                                 <div className="flex items-center gap-2">
                                                                                     <Checkbox 
                                                                                        id={`${patient.id}-${plan.field}`} 
                                                                                        checked={!!patientNotes[patient.id]?.[plan.field]}
                                                                                        onCheckedChange={(checked) => handleNoteChange(patient.id, plan.field, checked ? { status: 'IMMEDIATE', date: null} : null)}
                                                                                        disabled={patient.doctorHasSaved}
                                                                                    />
                                                                                    <Label htmlFor={`${patient.id}-${plan.field}`} className="text-sm font-normal">Requires {plan.title}</Label>
                                                                                 </div>
                                                                                {!!patientNotes[patient.id]?.[plan.field] && (
                                                                                <div className="pl-4">
                                                                                <RadioGroup
                                                                                    value={(patientNotes[patient.id]?.[plan.field] as any)?.status || 'IMMEDIATE'}
                                                                                    onValueChange={(value) => handlePlanChange(patient.id, plan.field, 'status', value as 'IMMEDIATE' | 'PLANNED')}
                                                                                    className="flex gap-4"
                                                                                    disabled={patient.doctorHasSaved}
                                                                                >
                                                                                    <div className="flex items-center space-x-2">
                                                                                        <RadioGroupItem value="IMMEDIATE" id={`${patient.id}-${plan.id}-immediate`} />
                                                                                        <Label htmlFor={`${patient.id}-${plan.id}-immediate`}>Immediate</Label>
                                                                                    </div>
                                                                                    <div className="flex items-center space-x-2">
                                                                                        <RadioGroupItem value="PLANNED" id={`${patient.id}-${plan.id}-planned`} />
                                                                                        <Label htmlFor={`${patient.id}-${plan.id}-planned`}>Planned</Label>
                                                                                    </div>
                                                                                </RadioGroup>
                                                                                {(patientNotes[patient.id]?.[plan.field] as any)?.status === 'PLANNED' && (
                                                                                    <Popover>
                                                                                        <PopoverTrigger asChild>
                                                                                            <Button
                                                                                                variant={"outline"}
                                                                                                className={cn("w-[240px] pl-3 text-left font-normal mt-2", !(patientNotes[patient.id]?.[plan.field] as any)?.date && "text-muted-foreground")}
                                                                                                disabled={patient.doctorHasSaved}
                                                                                            >
                                                                                                {(patientNotes[patient.id]?.[plan.field] as any)?.date ? (
                                                                                                    format(new Date((patientNotes[patient.id]?.[plan.field] as any)?.date as any), "PPP")
                                                                                                ) : (
                                                                                                    <span>Pick a date</span>
                                                                                                )}
                                                                                                <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                                                                                            </Button>
                                                                                        </PopoverTrigger>
                                                                                        <PopoverContent className="w-auto p-0" align="start">
                                                                                            <Calendar
                                                                                                mode="single"
                                                                                                selected={(patientNotes[patient.id]?.[plan.field] as any)?.date ? new Date((patientNotes[patient.id]?.[plan.field] as any)?.date as any) : undefined}
                                                                                                onSelect={(date) => handlePlanChange(patient.id, plan.field, 'date', date)}
                                                                                                disabled={(date) => date < new Date() || patient.doctorHasSaved}
                                                                                                initialFocus
                                                                                            />
                                                                                        </PopoverContent>
                                                                                    </Popover>
                                                                                )}
                                                                                </div>
                                                                                )}
                                                                            </div>
                                                                        ))}


                                                                        <div className="flex justify-end">
                                                                            <Button size="sm" onClick={() => handleSave(patient.id)} disabled={patient.doctorHasSaved}>
                                                                                <CheckCircle2 className="mr-2 h-4 w-4" /> Save & Update Status
                                                                            </Button>
                                                                        </div>
                                                                    </div>
                                                                    )}
                                                                </AccordionContent>
                                                            </AccordionItem>
                                                            </Card>
                                                        </Accordion>
                                                    ))}
                                                </AccordionContent>
                                            </AccordionItem>
                                        </Card>
                                    ))}
                                </Accordion>
                            </AccordionContent>
                        </AccordionItem>
                     </Card>
                ))}
            </Accordion>
            
            {/* Camera Dialog */}
            <Dialog open={isCameraDialogOpen} onOpenChange={handleCameraDialogChange}>
                <DialogContent>
                    <DialogHeader><DialogTitle>Take Prescription Photo</DialogTitle></DialogHeader>
                    {hasCameraPermission === true && (
                        <>
                            <video ref={videoRef} className="w-full aspect-video rounded-md" autoPlay muted playsInline/>
                            <DialogFooter>
                                <Button onClick={takePhoto}>Take Photo</Button>
                            </DialogFooter>
                        </>
                    )}
                     {hasCameraPermission === false && (
                        <div className="text-red-500 text-center p-4">Camera permission is required. Please enable it in your browser settings and refresh the page.</div>
                    )}
                    {hasCameraPermission === null && (
                        <div className="flex justify-center items-center p-4">
                            <Loader2 className="h-6 w-6 animate-spin" />
                            <span className="ml-2">Requesting camera access...</span>
                        </div>
                    )}
                </DialogContent>
            </Dialog>
            
            {/* Image Preview Dialog */}
            <Dialog open={!!previewImage} onOpenChange={(open) => !open && setPreviewImage(null)}>
                <DialogContent className="max-w-3xl">
                    <DialogHeader><DialogTitle>Prescription Preview</DialogTitle></DialogHeader>
                    {previewImage && <Image src={previewImage} alt="Prescription Preview" width={800} height={600} style={{ objectFit: 'contain', width: '100%', height: 'auto' }} />}
                </DialogContent>
            </Dialog>

        </div>
    );
}
