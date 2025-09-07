
"use client";

import { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Stethoscope, CheckCircle2, Loader2, User, Upload, FlaskConical, Atom, Pill, Camera, CalendarIcon, Hospital, Scissors, Eye, AlertTriangle } from "lucide-react";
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
import { Tooltip, TooltipContent, TooltipTrigger, TooltipProvider } from '@/components/ui/tooltip';
import { useAuth } from '@/context/auth-context';


interface Doctor {
    id: string;
    name: string;
    department: string;
    patients: Patient[];
    completedCount: number;
    pendingCount: number;
    labPendingCount: number;
    radiologyPendingCount: number;
}

interface Department {
    id: string;
    name: string;
    doctors: Doctor[];
    completedCount: number;
    pendingCount: number;
    labPendingCount: number;
    radiologyPendingCount: number;
}


const RADIOLOGY_TESTS = ["CT", "X-RAY", "PET-CT", "MRI", "ULTRASOUND"];

const safeFormatDate = (date: any): Date | undefined => {
    if (!date) return undefined;
    if (date instanceof Timestamp) return date.toDate();
    if (typeof date === 'string' || date instanceof Date) {
        const d = new Date(date);
        if (!isNaN(d.getTime())) return d;
    }
    return undefined;
};


export default function DoctorPage() {
    const [departments, setDepartments] = useState<Department[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [isSaving, setIsSaving] = useState<Record<string, boolean>>({});
    const [currentDate, setCurrentDate] = useState('');
    const [patientNotes, setPatientNotes] = useState<Record<string, Partial<Patient>>>({});
    const [isCameraDialogOpen, setIsCameraDialogOpen] = useState(false);
    const [activePatientId, setActivePatientId] = useState<string | null>(null);
    const [previewImage, setPreviewImage] = useState<string | null>(null);
    const [hasCameraPermission, setHasCameraPermission] = useState(false);
    const { userProfile } = useAuth();
    
    const { toast } = useToast();
    const { videoRef, takePhoto, photo, clearPhoto, stopStream, getCameraPermission } = useCamera();

    useEffect(() => {
        setCurrentDate(format(new Date(), 'MMMM dd, yyyy'));
    }, []);

    const fetchData = useCallback(async () => {
        if (!userProfile) return;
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
            const allDoctors = doctorSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Omit<Doctor, 'patients' | 'completedCount' | 'pendingCount' | 'labPendingCount' | 'radiologyPendingCount'>));

            const patientsByDoctor: Record<string, Patient[]> = {};
            allPatients.forEach(p => {
                const doctorName = p.doctorName.toUpperCase();
                if (!patientsByDoctor[doctorName]) {
                    patientsByDoctor[doctorName] = [];
                }
                patientsByDoctor[doctorName].push(p);
            });
            
             let deptsFromDb = deptSnapshot.docs.map(deptDoc => {
                const deptName = deptDoc.data().name.toUpperCase();
                
                const doctorsInDept = allDoctors
                    .filter(d => d.department.toUpperCase() === deptName)
                    .map(d => {
                        const statusOrder = { 'PENDING': 0, 'COMPLETED': 1 };
                        const doctorPatients = (patientsByDoctor[d.name.toUpperCase()] || []).sort((a,b) => {
                            const statusA = statusOrder[a.status] ?? 2;
                            const statusB = statusOrder[b.status] ?? 2;
                            if (statusA !== statusB) {
                                return statusA - statusB;
                            }
                            return a.patientName.localeCompare(b.patientName);
                        });
                        
                        const counts = {
                            completed: 0,
                            pending: 0,
                            labPending: 0,
                            radiologyPending: 0,
                        };

                        doctorPatients.forEach(p => {
                           if (p.status === 'COMPLETED') {
                                counts.completed++;
                           } else { 
                               if (!p.doctorHasSaved) {
                                    counts.pending++;
                               }
                               if (p.labTests?.status === 'REQUESTED') {
                                    counts.labPending++;
                                 }
                               if (p.radiology?.plan?.status === 'REQUESTED') {
                                    counts.radiologyPending++;
                                }
                           }
                        });

                        return {
                            ...d,
                            patients: doctorPatients,
                            completedCount: counts.completed,
                            pendingCount: counts.pending,
                            labPendingCount: counts.labPending,
                            radiologyPendingCount: counts.radiologyPending,
                        }
                    })
                    .filter(d => d.patients.length > 0);

                const deptCounts = doctorsInDept.reduce((acc, doc) => {
                    acc.completed += doc.completedCount;
                    acc.pending += doc.pendingCount;
                    acc.labPending += doc.labPendingCount;
                    acc.radiologyPending += doc.radiologyPendingCount;
                    return acc;
                }, { completed: 0, pending: 0, labPending: 0, radiologyPending: 0 });

                return { 
                    id: deptDoc.id, 
                    name: deptName, 
                    doctors: doctorsInDept, 
                    completedCount: deptCounts.completed, 
                    pendingCount: deptCounts.pending,
                    labPendingCount: deptCounts.labPending,
                    radiologyPendingCount: deptCounts.radiologyPending,
                };
            }).filter(d => d.doctors.flatMap(doc => doc.patients).length > 0);
            
            // PERMISSION CHECK
            const isAdmin = userProfile?.permissions?.admin?.read === true;
            let visibleDepts = deptsFromDb;

            if (!isAdmin) {
                const allowedDepts = userProfile?.departmentAccess?.map(d => d.toUpperCase()) || [];
                visibleDepts = deptsFromDb.filter(d => allowedDepts.includes(d.name.toUpperCase()));
            }


            visibleDepts = visibleDepts.sort((a, b) => {
                const aHasPending = a.pendingCount > 0 || a.labPendingCount > 0 || a.radiologyPendingCount > 0;
                const bHasPending = b.pendingCount > 0 || b.labPendingCount > 0 || b.radiologyPendingCount > 0;

                if (aHasPending && !bHasPending) return -1;
                if (!aHasPending && bHasPending) return 1;
                return a.name.localeCompare(b.name);
            });


            setDepartments(visibleDepts);
        } catch (error) {
            console.error("Failed to load data:", error);
            toast({ variant: 'destructive', title: 'Error', description: 'Failed to load rota. Check connection and Firestore rules.' });
        } finally {
            setIsLoading(false);
        }
    }, [toast, userProfile]);


    useEffect(() => {
        fetchData();
    }, [fetchData]);
    
    useEffect(() => {
        const setupCamera = async () => {
             if (isCameraDialogOpen) {
                const stream = await getCameraPermission();
                if (stream) {
                    setHasCameraPermission(true);
                    if (videoRef.current) {
                        videoRef.current.srcObject = stream;
                    }
                } else {
                    setHasCameraPermission(false);
                     toast({
                        variant: 'destructive',
                        title: 'Camera Access Denied',
                        description: 'Please enable camera permissions in your browser settings to use this app.',
                    });
                }
            }
        };
        setupCamera();

        return () => {
            if (isCameraDialogOpen) {
                stopStream();
            }
        };
    }, [isCameraDialogOpen, getCameraPermission, stopStream, toast, videoRef]);
    
    const handleNoteChange = <K extends keyof Patient>(patientId: string, field: K, value: Patient[K]) => {
        setPatientNotes(prev => ({
            ...prev,
            [patientId]: {
                ...prev[patientId],
                [field]: value
            }
        }));
    };

    const handleAdmissionChange = (patientId: string, admissionType: 'medicalAdmission' | 'surgicalAdmission') => {
        setPatientNotes(prev => {
            const currentNotes = prev[patientId] || {};
            const otherAdmissionType = admissionType === 'medicalAdmission' ? 'surgicalAdmission' : 'medicalAdmission';
            const isChecking = !(currentNotes[admissionType] as any)?.status;

            const newAdmissionState = isChecking
                ? { status: 'IMMEDIATE', date: null }
                : null;

            return {
                ...prev,
                [patientId]: {
                    ...currentNotes,
                    [admissionType]: newAdmissionState,
                    ...(isChecking && { [otherAdmissionType]: null }),
                }
            };
        });
    };
    
    const handlePhotoChange = (patientId: string, slot: 0 | 1, dataUrl: string | null) => {
        setPatientNotes(prev => {
            const currentImages = prev[patientId]?.prescriptionImages || [null, null];
            const newImages = [...currentImages] as [string | null, string | null];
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
            let newTests = currentRadiology?.tests || [];

            if (checked) {
                newTests = [...newTests, test];
            } else {
                newTests = newTests.filter(t => t !== test);
            }
            
            const newRadiology = {
                ...currentRadiology,
                tests: newTests,
                plan: newTests.length > 0 ? (currentRadiology?.plan || { status: 'IMMEDIATE', date: null }) : null
            };

            return {
                ...prev,
                [patientId]: {
                    ...prev[patientId],
                    radiology: newRadiology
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
        if (photo && activePatientId !== null) {
            const notes = patientNotes[activePatientId] || {};
            const currentImages = notes.prescriptionImages || [null, null];
            const availableSlot = currentImages.findIndex(img => img === null) as 0 | 1 | -1;
            
            if (availableSlot !== -1) {
                handlePhotoChange(activePatientId, availableSlot, photo);
            }
            handleCameraDialogChange(false);
        }
    }, [photo, activePatientId]);

    const handleSave = async (patientId: string) => {
        setIsSaving(prev => ({ ...prev, [patientId]: true }));
        const patientNotesForId = patientNotes[patientId];
        const originalPatient = departments.flatMap(d => d.doctors).flatMap(d => d.patients).find(p => p.id === patientId);

        if (!patientNotesForId || !originalPatient) {
            toast({ variant: 'destructive', title: 'Error', description: 'No changes to save.' });
            setIsSaving(prev => ({ ...prev, [patientId]: false }));
            return;
        }

        const finalPatientData: Partial<Patient> = { ...patientNotesForId };
        const isInitialSave = !originalPatient.doctorHasSaved;
        
        if (isInitialSave) {
            finalPatientData.doctorHasSaved = true;

            if (finalPatientData.medicalAdmission) finalPatientData.medicalAdmission = { ...finalPatientData.medicalAdmission, status: 'REQUESTED' };
            if (finalPatientData.surgicalAdmission) finalPatientData.surgicalAdmission = { ...finalPatientData.surgicalAdmission, status: 'REQUESTED' };
            if (finalPatientData.labTests?.plan) finalPatientData.labTests = { ...finalPatientData.labTests, status: 'REQUESTED' };
            if (finalPatientData.radiology?.tests?.length) finalPatientData.radiology = { ...finalPatientData.radiology, plan: { ...finalPatientData.radiology.plan!, status: 'REQUESTED' } };
            if (finalPatientData.pharmacy) finalPatientData.pharmacy = { ...finalPatientData.pharmacy, status: 'PENDING' };
        }
        
        const hasPendingLab = finalPatientData.labTests?.status === 'REQUESTED';
        const hasPendingRadiology = finalPatientData.radiology?.plan?.status === 'REQUESTED';

        const wasLabDone = !wasLabRequested(originalPatient) || originalPatient.labTests?.status === 'COMPLETED' || originalPatient.labTests?.status === 'CANCELLED';
        const wasRadioDone = !wasRadiologyRequested(originalPatient) || originalPatient.radiology?.plan?.status === 'COMPLETED' || originalPatient.radiology?.plan?.status === 'CANCELLED';
        
        if (isInitialSave) {
            if (!hasPendingLab && !hasPendingRadiology) {
                finalPatientData.status = 'COMPLETED';
            } else {
                finalPatientData.status = 'PENDING';
            }
        } else if (wasLabDone && wasRadioDone) {
             finalPatientData.status = 'COMPLETED';
        }

        const patientRef = doc(db, "patients", patientId);
        try {
            await updateDoc(patientRef, finalPatientData as any);
            toast({ title: 'Success', description: 'Patient record updated successfully.' });
            fetchData();
            setPatientNotes(prev => {
                const newNotes = { ...prev };
                delete newNotes[patientId];
                return newNotes;
            });
        } catch (error) {
            console.error("Failed to update patient record:", error);
            toast({ variant: 'destructive', title: 'Error', description: 'Failed to save patient record.' });
        } finally {
            setIsSaving(prev => ({ ...prev, [patientId]: false }));
        }
    };

    
    const initializeNotes = (patient: Patient) => {
      if (!patientNotes[patient.id]) {
        setPatientNotes(prev => ({
          ...prev,
          [patient.id]: {
            pharmacy: patient.pharmacy || null,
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
    
    const openCameraForPatient = (patientId: string) => {
        const notes = patientNotes[patientId] || {};
        const currentImages = notes.prescriptionImages || [null, null];
        const availableSlot = currentImages.findIndex(img => img === null) as 0 | 1 | -1;

        if (availableSlot === -1) {
             toast({ variant: 'destructive', title: 'No Slots', description: 'Both prescription photo slots are full.' });
            return;
        }
        
        clearPhoto();
        setActivePatientId(patientId);
        setIsCameraDialogOpen(true);
    };
    

    const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>, patientId: string) => {
        const file = e.target.files?.[0];
        if (file) {
            const notes = patientNotes[patientId] || {};
            const currentImages = notes.prescriptionImages || [null, null];
            const availableSlot = currentImages.findIndex(img => img === null) as 0 | 1 | -1;

            if (availableSlot === -1) {
                toast({ variant: 'destructive', title: 'No Slots', description: 'Both prescription photo slots are full.' });
                return;
            }

            const reader = new FileReader();
            reader.onload = (event) => {
                const dataUrl = event.target?.result as string;
                handlePhotoChange(patientId, availableSlot, dataUrl);
            };
            reader.readAsDataURL(file);
        }
    };

    const handleCameraDialogChange = (open: boolean) => {
        if (!open) {
            stopStream();
            clearPhoto();
            setActivePatientId(null);
        }
        setIsCameraDialogOpen(open);
    };

    const renderHeader = () => {
        const totalCompleted = departments.reduce((acc, d) => acc + d.completedCount, 0);
        const totalPending = departments.reduce((acc, d) => acc + d.pendingCount, 0);
        const totalLabPending = departments.reduce((acc, d) => acc + d.labPendingCount, 0);
        const totalRadiologyPending = departments.reduce((acc, d) => acc + d.radiologyPendingCount, 0);

        return (
            <Card className="shadow-sm sticky top-0 z-10 bg-background/95 backdrop-blur-sm rounded-none border-x-0 border-t-0">
                <CardHeader className="p-2">
                    <div className="flex justify-between items-center">
                        <div className="flex items-center gap-2">
                            <Stethoscope className="w-5 h-5 text-primary" />
                            <div>
                                <CardTitle className="text-sm font-headline">Doctor's Rota</CardTitle>
                                <CardDescription className="text-xs">{currentDate}</CardDescription>
                            </div>
                        </div>
                         <div className="flex gap-1 sm:gap-2 flex-wrap justify-end">
                            <Badge variant="secondary" className="bg-green-100 text-green-800 text-xs px-1.5 py-0.5 sm:px-2.5 sm:py-0.5">Completed: {totalCompleted}</Badge>
                            <Badge variant="destructive" className="text-xs px-1.5 py-0.5 sm:px-2.5 sm:py-0.5">Pending: {totalPending}</Badge>
                            {totalLabPending > 0 && <Badge variant="destructive" className="bg-orange-100 text-orange-800 text-xs px-1.5 py-0.5 sm:px-2.5 sm:py-0.5">Lab Pending: {totalLabPending}</Badge>}
                            {totalRadiologyPending > 0 && <Badge variant="destructive" className="bg-blue-100 text-blue-800 text-xs px-1.5 py-0.5 sm:px-2.5 sm:py-0.5">Radiology Pending: {totalRadiologyPending}</Badge>}
                        </div>
                    </div>
                </CardHeader>
            </Card>
        );
    }
    
    const wasLabRequested = (patient: Patient) => !!patient.labTests?.plan;
    const wasRadiologyRequested = (patient: Patient) => !!patient.radiology?.tests && patient.radiology.tests.length > 0;

    const renderPatientDetails = (patient: Patient) => {
        const notes = patientNotes[patient.id] || patient;
        const isCurrentlySaving = isSaving[patient.id];
        const isInitialConsultSaved = !!patient.doctorHasSaved;
        
        const isLabReportCompleted = wasLabRequested(patient) && patient.labTests?.status === 'COMPLETED';
        const isRadiologyReportCompleted = wasRadiologyRequested(patient) && patient.radiology?.plan?.status === 'COMPLETED';
        
        const isReviewing = 
            isInitialConsultSaved &&
            patient.status !== 'COMPLETED' &&
            (!wasLabRequested(patient) || isLabReportCompleted || patient.labTests?.status === 'CANCELLED') &&
            (!wasRadiologyRequested(patient) || isRadiologyReportCompleted || patient.radiology?.plan?.status === 'CANCELLED');
        
        const canEditAdmissions = !isInitialConsultSaved || (isReviewing && !patient.medicalAdmission && !patient.surgicalAdmission);
        
        const getButtonState = () => {
             if (patient.status === 'COMPLETED') {
                return (
                    <Button size="sm" disabled>
                        <CheckCircle2 className="mr-2 h-4 w-4" />
                        Completed
                    </Button>
                );
            }
            if (isReviewing) {
                 return (
                    <Button size="sm" onClick={() => handleSave(patient.id)} disabled={isCurrentlySaving}>
                        {isCurrentlySaving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-2 h-4 w-4" />}
                        Review Reports
                    </Button>
                );
            }
            if (!isInitialConsultSaved) {
                return (
                    <Button size="sm" onClick={() => handleSave(patient.id)} disabled={isCurrentlySaving}>
                        {isCurrentlySaving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle2 className="mr-2 h-4 w-4" />}
                        Save & Update Status
                    </Button>
                );
            }
            return null;
        };


        return (
            <Card key={patient.id} className="mb-2 shadow-sm" >
                <Accordion type="single" collapsible onValueChange={(value) => { if (value) initializeNotes(patient); }}>
                    <AccordionItem value={patient.id} className="border-b-0">
                        <AccordionTrigger className="p-2 hover:no-underline text-sm font-medium">
                            <div className="flex items-center justify-between w-full gap-2">
                                <div className="flex items-center gap-2 truncate">
                                    <User className="h-4 w-4 text-muted-foreground flex-shrink-0"/>
                                    <span className="truncate text-xs sm:text-sm">{patient.patientName} ({patient.umrno})</span>
                                </div>
                                <div className="flex items-center gap-1 sm:gap-2 flex-wrap justify-end flex-shrink-0">
                                     {patient.status === 'COMPLETED' ? (
                                        <Badge variant="default" className="bg-green-600 text-white text-xs">DONE</Badge>
                                    ) : (
                                        <>
                                            {!patient.doctorHasSaved && <Badge variant="destructive" className="text-xs px-1.5">Consult</Badge>}
                                            
                                            {patient.labTests?.status === 'REQUESTED' && <Badge variant="destructive" className="bg-orange-100 text-orange-800 text-xs px-1.5">Lab</Badge>}
                                            {patient.labTests?.status === 'COMPLETED' && <Badge variant="destructive" className="bg-amber-100 text-amber-800 text-xs px-1.5">Lab Done</Badge>}

                                            {patient.radiology?.plan?.status === 'REQUESTED' && <Badge variant="destructive" className="bg-blue-100 text-blue-800 text-xs px-1.5">Radio</Badge>}
                                            {patient.radiology?.plan?.status === 'COMPLETED' && <Badge variant="destructive" className="bg-sky-100 text-sky-800 text-xs px-1.5">Radio Done</Badge>}
                                        </>
                                    )}
                                    <Badge variant={patient.appointmentType === 'NEW' ? 'default' : 'secondary'} className="text-xs px-1.5">{patient.appointmentType}</Badge>
                                </div>
                            </div>
                        </AccordionTrigger>
                        <AccordionContent className="p-2 sm:p-4 border-t bg-secondary/20">
                            <div className="space-y-4">
                                
                                {/* Prescription */}
                                <div className="space-y-2">
                                    <Label className="font-semibold flex items-center gap-2 text-xs sm:text-sm"><Camera className="h-4 w-4" /> Prescription Upload</Label>
                                    <div className="flex gap-2">
                                        {[0, 1].map(slot => (
                                            <div key={slot} className="w-16 h-16 border rounded-md relative group bg-background flex items-center justify-center">
                                                {(notes.prescriptionImages?.[slot] || patient.prescriptionImages?.[slot]) ? (
                                                    <>
                                                        <Image src={(notes.prescriptionImages?.[slot] || patient.prescriptionImages?.[slot]) as string} alt={`Prescription Preview ${slot+1}`} layout="fill" objectFit="contain" className="rounded-md" />
                                                        <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 flex items-center justify-center gap-2 transition-opacity">
                                                            <Dialog>
                                                                <DialogTrigger asChild>
                                                                    <Button variant="outline" size="icon" className="h-8 w-8" onClick={() => setPreviewImage((notes.prescriptionImages?.[slot] || patient.prescriptionImages?.[slot]) ?? null)}> <Eye className="h-4 w-4" /> </Button>
                                                                </DialogTrigger>
                                                            </Dialog>
                                                            <Button variant="destructive" size="icon" className="h-8 w-8" disabled={isInitialConsultSaved} onClick={() => handlePhotoChange(patient.id, slot as 0 | 1, null)}>X</Button>
                                                        </div>
                                                    </>
                                                ) : (
                                                    <span className="text-xs text-muted-foreground">Slot {slot + 1}</span>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                    <div className="flex gap-2 items-center">
                                        <Button variant="outline" size="sm" onClick={() => openCameraForPatient(patient.id)} disabled={isInitialConsultSaved || (notes.prescriptionImages || [null, null]).every(img => img !== null)}>
                                            <Camera className="mr-2 h-4 w-4"/> Camera
                                        </Button>
                                        <Button asChild variant="outline" size="sm" disabled={isInitialConsultSaved || (notes.prescriptionImages || [null, null]).every(img => img !== null)}>
                                            <Label className="cursor-pointer">
                                                <Upload className="mr-2 h-4 w-4" /> File
                                                <input type="file" accept="image/*" className="sr-only" onChange={(e) => handleFileSelect(e, patient.id)} disabled={isInitialConsultSaved}/>
                                            </Label>
                                        </Button>
                                    </div>
                                </div>

                                {/* Pharmacy */}
                                <div className="space-y-2">
                                    <div className="flex items-center gap-2">
                                        <Checkbox 
                                            id={`${patient.id}-pharmacy`} 
                                            checked={!!notes.pharmacy}
                                            onCheckedChange={(checked) => handleNoteChange(patient.id, 'pharmacy', checked ? { status: 'PENDING' } : null)}
                                            disabled={isInitialConsultSaved}
                                        />
                                        <Label htmlFor={`${patient.id}-pharmacy`} className="text-sm font-semibold flex items-center gap-2"><Pill className="h-4 w-4" /> Issue from Pharmacy</Label>
                                    </div>
                                </div>
                                
                                {/* Lab Tests */}
                                 <div className="space-y-2">
                                    <div className="flex items-center gap-2">
                                        <Checkbox 
                                            id={`${patient.id}-labTests`} 
                                            checked={!!notes.labTests?.plan}
                                            onCheckedChange={(checked) => handleNoteChange(patient.id, 'labTests', checked ? { status: null, plan: { status: 'IMMEDIATE', date: null } } : { status: null, plan: null })}
                                            disabled={isInitialConsultSaved}
                                        />
                                        <Label htmlFor={`${patient.id}-labTests`} className="font-semibold flex items-center gap-2 text-sm"><FlaskConical className="h-4 w-4" /> Lab Tests</Label>
                                    </div>
                                    {!!notes.labTests?.plan && (
                                    <div className="pt-2 pl-6">
                                        <RadioGroup
                                            value={(notes.labTests?.plan as any)?.status || 'IMMEDIATE'}
                                            onValueChange={(value) => handlePlanChange(patient.id, 'labTests', 'status', value as 'IMMEDIATE' | 'PLANNED')}
                                            className="flex gap-4"
                                            disabled={isInitialConsultSaved}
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
                                        {(notes.labTests?.plan as any)?.status === 'PLANNED' && (
                                            <Popover>
                                                <PopoverTrigger asChild>
                                                    <Button
                                                        variant={"outline"}
                                                        className={cn("w-full sm:w-[240px] pl-3 text-left font-normal mt-2", !(notes.labTests as any)?.plan?.date && "text-muted-foreground")}
                                                        disabled={isInitialConsultSaved}
                                                    >
                                                        {(notes.labTests as any)?.plan?.date ? (
                                                            format(safeFormatDate((notes.labTests as any)?.plan?.date)!, "PPP")
                                                        ) : (
                                                            <span>Pick a date</span>
                                                        )}
                                                        <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                                                    </Button>
                                                </PopoverTrigger>
                                                <PopoverContent className="w-auto p-0" align="start">
                                                    <Calendar
                                                        mode="single"
                                                        selected={safeFormatDate((notes.labTests as any)?.plan?.date)}
                                                        onSelect={(date) => handlePlanChange(patient.id, 'labTests', 'date', date)}
                                                        disabled={(date) => date < new Date() || isInitialConsultSaved}
                                                        initialFocus
                                                    />
                                                </PopoverContent>
                                            </Popover>
                                        )}
                                    </div>
                                )}
                                </div>

                                {/* Radiology */}
                                <div className="space-y-2">
                                    <div className="flex items-center gap-2">
                                        <Checkbox
                                            id={`${patient.id}-radiology-main`}
                                            checked={(notes.radiology?.tests || []).length > 0}
                                            onCheckedChange={(checked) => {
                                                handleNoteChange(patient.id, 'radiology', { tests: checked ? (notes.radiology?.tests || []) : [], plan: checked ? (notes.radiology?.plan || { status: 'IMMEDIATE', date: null }) : null });
                                            }}
                                            disabled={isInitialConsultSaved}
                                        />
                                        <Label htmlFor={`${patient.id}-radiology-main`} className="font-semibold flex items-center gap-2 text-sm"><Atom className="h-4 w-4" /> Radiology</Label>
                                    </div>
                                    <div className="grid grid-cols-2 md:grid-cols-3 gap-2 pl-6">
                                        {RADIOLOGY_TESTS.map(test => (
                                            <div key={test} className="flex items-center gap-2">
                                                <Checkbox 
                                                    id={`${patient.id}-radiology-${test}`} 
                                                    checked={(notes.radiology?.tests || []).includes(test)}
                                                    onCheckedChange={(checked) => handleRadiologyTestChange(patient.id, test, !!checked)}
                                                    disabled={isInitialConsultSaved}
                                                />
                                                <Label htmlFor={`${patient.id}-radiology-${test}`} className="text-sm font-normal">{test}</Label>
                                            </div>
                                        ))}
                                    </div>
                                    {((notes.radiology?.tests || []).length > 0) && (
                                        <div className="pt-2 pl-6">
                                            <RadioGroup
                                                value={(notes.radiology?.plan as any)?.status || 'IMMEDIATE'}
                                                onValueChange={(value) => handlePlanChange(patient.id, 'radiology', 'status', value as 'IMMEDIATE' | 'PLANNED')}
                                                className="flex gap-4"
                                                disabled={isInitialConsultSaved}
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
                                            {(notes.radiology?.plan as any)?.status === 'PLANNED' && (
                                                <Popover>
                                                    <PopoverTrigger asChild>
                                                        <Button
                                                            variant={"outline"}
                                                            className={cn("w-full sm:w-[240px] pl-3 text-left font-normal mt-2", !(notes.radiology as any)?.plan?.date && "text-muted-foreground")}
                                                            disabled={isInitialConsultSaved}
                                                        >
                                                            {(notes.radiology as any)?.plan?.date ? (
                                                                format(safeFormatDate((notes.radiology as any)?.plan?.date)!, "PPP")
                                                            ) : (
                                                                <span>Pick a date</span>
                                                            )}
                                                            <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                                                        </Button>
                                                    </PopoverTrigger>
                                                    <PopoverContent className="w-auto p-0" align="start">
                                                        <Calendar
                                                            mode="single"
                                                            selected={safeFormatDate((notes.radiology as any)?.plan?.date)}
                                                            onSelect={(date) => handlePlanChange(patient.id, 'radiology', 'date', date)}
                                                            disabled={(date) => date < new Date() || isInitialConsultSaved}
                                                            initialFocus
                                                        />
                                                    </PopoverContent>
                                                </Popover>
                                            )}
                                        </div>
                                    )}
                                </div>


                                {/* Admissions */}
                                <div className="space-y-2">
                                    <div className="flex items-center gap-2">
                                        <Checkbox 
                                            id={`${patient.id}-medicalAdmission`} 
                                            checked={!!notes.medicalAdmission}
                                            onCheckedChange={() => handleAdmissionChange(patient.id, 'medicalAdmission')}
                                            disabled={!canEditAdmissions || !!notes.surgicalAdmission}
                                        />
                                        <Label htmlFor={`${patient.id}-medicalAdmission`} className="font-semibold flex items-center gap-2 text-sm"><Hospital className="h-4 w-4" /> Medical Admission</Label>
                                    </div>
                                    {!!notes.medicalAdmission && (
                                        <div className="pl-6">
                                        <RadioGroup
                                            value={(notes.medicalAdmission as any)?.status || 'IMMEDIATE'}
                                            onValueChange={(value) => handlePlanChange(patient.id, 'medicalAdmission', 'status', value as 'IMMEDIATE' | 'PLANNED')}
                                            className="flex gap-4"
                                            disabled={!canEditAdmissions}
                                        >
                                            <div className="flex items-center space-x-2">
                                                <RadioGroupItem value="IMMEDIATE" id={`${patient.id}-medical-immediate`} />
                                                <Label htmlFor={`${patient.id}-medical-immediate`}>Immediate</Label>
                                            </div>
                                            <div className="flex items-center space-x-2">
                                                <RadioGroupItem value="PLANNED" id={`${patient.id}-medical-planned`} />
                                                <Label htmlFor={`${patient.id}-medical-planned`}>Planned</Label>
                                            </div>
                                        </RadioGroup>
                                        {(notes.medicalAdmission as any)?.status === 'PLANNED' && (
                                            <Popover>
                                                <PopoverTrigger asChild>
                                                    <Button
                                                        variant={"outline"}
                                                        className={cn("w-full sm:w-[240px] pl-3 text-left font-normal mt-2", !(notes.medicalAdmission as any)?.date && "text-muted-foreground")}
                                                        disabled={!canEditAdmissions}
                                                    >
                                                        {(notes.medicalAdmission as any)?.date ? (
                                                            format(safeFormatDate((notes.medicalAdmission as any)?.date)!, "PPP")
                                                        ) : (
                                                            <span>Pick a date</span>
                                                        )}
                                                        <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                                                    </Button>
                                                </PopoverTrigger>
                                                <PopoverContent className="w-auto p-0" align="start">
                                                    <Calendar
                                                        mode="single"
                                                        selected={safeFormatDate((notes.medicalAdmission as any)?.date)}
                                                        onSelect={(date) => handlePlanChange(patient.id, 'medicalAdmission', 'date', date)}
                                                        disabled={(date) => date < new Date() || !canEditAdmissions}
                                                        initialFocus
                                                    />
                                                </PopoverContent>
                                            </Popover>
                                        )}
                                        </div>
                                    )}
                                </div>
                                <div className="space-y-2">
                                    <div className="flex items-center gap-2">
                                        <Checkbox 
                                            id={`${patient.id}-surgicalAdmission`} 
                                            checked={!!notes.surgicalAdmission}
                                            onCheckedChange={() => handleAdmissionChange(patient.id, 'surgicalAdmission')}
                                            disabled={!canEditAdmissions || !!notes.medicalAdmission}
                                        />
                                        <Label htmlFor={`${patient.id}-surgicalAdmission`} className="font-semibold flex items-center gap-2 text-sm"><Scissors className="h-4 w-4" /> Surgical Admission</Label>
                                    </div>
                                    {!!notes.surgicalAdmission && (
                                        <div className="pl-6">
                                        <RadioGroup
                                            value={(notes.surgicalAdmission as any)?.status || 'IMMEDIATE'}
                                            onValueChange={(value) => handlePlanChange(patient.id, 'surgicalAdmission', 'status', value as 'IMMEDIATE' | 'PLANNED')}
                                            className="flex gap-4"
                                            disabled={!canEditAdmissions}
                                        >
                                            <div className="flex items-center space-x-2">
                                                <RadioGroupItem value="IMMEDIATE" id={`${patient.id}-surgical-immediate`} />
                                                <Label htmlFor={`${patient.id}-surgical-immediate`}>Immediate</Label>
                                            </div>
                                            <div className="flex items-center space-x-2">
                                                <RadioGroupItem value="PLANNED" id={`${patient.id}-surgical-planned`} />
                                                <Label htmlFor={`${patient.id}-surgical-planned`}>Planned</Label>
                                            </div>
                                        </RadioGroup>
                                        {(notes.surgicalAdmission as any)?.status === 'PLANNED' && (
                                            <Popover>
                                                <PopoverTrigger asChild>
                                                    <Button
                                                        variant={"outline"}
                                                        className={cn("w-full sm:w-[240px] pl-3 text-left font-normal mt-2", !(notes.surgicalAdmission as any)?.date && "text-muted-foreground")}
                                                        disabled={!canEditAdmissions}
                                                    >
                                                        {(notes.surgicalAdmission as any)?.date ? (
                                                            format(safeFormatDate((notes.surgicalAdmission as any)?.date)!, "PPP")
                                                        ) : (
                                                            <span>Pick a date</span>
                                                        )}
                                                        <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                                                    </Button>
                                                </PopoverTrigger>
                                                <PopoverContent className="w-auto p-0" align="start">
                                                    <Calendar
                                                        mode="single"
                                                        selected={safeFormatDate((notes.surgicalAdmission as any)?.date)}
                                                        onSelect={(date) => handlePlanChange(patient.id, 'surgicalAdmission', 'date', date)}
                                                        disabled={(date) => date < new Date() || !canEditAdmissions}
                                                        initialFocus
                                                    />
                                                </PopoverContent>
                                            </Popover>
                                        )}
                                        </div>
                                    )}
                                </div>
                                
                                <div className="flex justify-end gap-2">
                                    {getButtonState()}
                                </div>
                            </div>
                        </AccordionContent>
                    </AccordionItem>
                </Accordion>
            </Card>
        );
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
                {renderHeader()}
                <Card className="shadow-lg m-2">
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
        <TooltipProvider>
            <div className="h-full flex flex-col">
                {renderHeader()}
                
                <div className="flex-grow overflow-y-auto p-1 sm:p-2">
                    <Accordion type="single" collapsible className="w-full space-y-2" defaultValue={departments[0]?.id}>
                        {departments.map(dept => (
                            <Card key={dept.id} className="shadow-sm">
                                <AccordionItem value={dept.id} className="border-b-0">
                                     <AccordionTrigger className="p-2 hover:no-underline text-sm sm:text-base font-semibold">
                                        <div className="flex items-center justify-between w-full gap-2">
                                            <div className="flex-1 flex items-center gap-2 min-w-0">
                                                <Tooltip>
                                                    <TooltipTrigger asChild>
                                                        <div className="flex items-center gap-2 min-w-0 max-w-[150px] sm:max-w-xs md:max-w-sm">
                                                          <h3 className="text-primary font-bold text-sm truncate">{dept.name}</h3>
                                                          <span className="text-xs text-muted-foreground flex-shrink-0">
                                                              ({dept.doctors.flatMap(d => d.patients).length})
                                                          </span>
                                                        </div>
                                                    </TooltipTrigger>
                                                    <TooltipContent>
                                                        <p>{dept.name} ({dept.doctors.flatMap(d => d.patients).length} Patient{dept.doctors.flatMap(d => d.patients).length === 1 ? '' : 's'})</p>
                                                    </TooltipContent>
                                                </Tooltip>
                                            </div>
                                            <div className="flex gap-1 justify-end flex-shrink-0">
                                                <Badge variant="secondary" className="bg-green-100 text-green-800 text-xs px-1.5 py-0.5">C: {dept.completedCount}</Badge>
                                                <Badge variant="destructive" className="text-xs px-1.5 py-0.5">P: {dept.pendingCount}</Badge>
                                                {dept.labPendingCount > 0 && <Badge variant="destructive" className="bg-orange-100 text-orange-800 text-xs px-1.5 py-0.5">LP: {dept.labPendingCount}</Badge>}
                                                {dept.radiologyPendingCount > 0 && <Badge variant="destructive" className="bg-blue-100 text-blue-800 text-xs px-1.5 py-0.5">RP: {dept.radiologyPendingCount}</Badge>}
                                            </div>
                                        </div>
                                    </AccordionTrigger>
                                    <AccordionContent className="p-2 sm:p-4 border-t bg-secondary/30">
                                        <Accordion type="single" collapsible className="w-full space-y-2">
                                            {dept.doctors.map(doctor => (
                                                <AccordionItem value={doctor.id} key={doctor.id} className="border rounded-md bg-background">
                                                    <AccordionTrigger className="p-2 sm:p-3 hover:no-underline text-sm font-semibold">
                                                        <div className="flex justify-between items-center w-full gap-2">
                                                            <span className="truncate">Dr. {doctor.name}</span>
                                                            <div className="flex gap-1 flex-wrap justify-end flex-shrink-0">
                                                                <Badge variant="secondary" className="bg-green-100 text-green-800 text-xs px-1.5 py-0.5">C: {doctor.completedCount}</Badge>
                                                                <Badge variant="destructive" className="text-xs px-1.5 py-0.5">P: {doctor.pendingCount}</Badge>
                                                                {doctor.labPendingCount > 0 && <Badge variant="destructive" className="bg-orange-100 text-orange-800 text-xs px-1.5 py-05">LP: {doctor.labPendingCount}</Badge>}
                                                                {doctor.radiologyPendingCount > 0 && <Badge variant="destructive" className="bg-blue-100 text-blue-800 text-xs px-1.5 py-0.5">RP: {doctor.radiologyPendingCount}</Badge>}
                                                            </div>
                                                        </div>
                                                    </AccordionTrigger>
                                                    <AccordionContent className="px-2 pb-2 sm:px-4 pt-2 border-t">
                                                        <div className="space-y-2">
                                                            {doctor.patients.map(patient => renderPatientDetails(patient))}
                                                        </div>
                                                    </AccordionContent>
                                                </AccordionItem>
                                            ))}
                                        </Accordion>
                                    </AccordionContent>
                                </AccordionItem>
                            </Card>
                        ))}
                    </Accordion>
                </div>
                
                {/* Dialogs */}
                <Dialog open={isCameraDialogOpen} onOpenChange={handleCameraDialogChange}>
                    <DialogContent>
                        <DialogHeader><DialogTitle>Take Prescription Photo</DialogTitle></DialogHeader>
                        <div className="relative">
                            <video ref={videoRef} className="w-full aspect-video rounded-md bg-black" autoPlay muted playsInline />
                            {!hasCameraPermission && (
                                <div className="absolute inset-0 flex items-center justify-center bg-black/80">
                                    <Alert variant="destructive" className="w-auto">
                                        <AlertTriangle className="h-4 w-4" />
                                        <AlertTitle>Camera Access Required</AlertTitle>
                                        <AlertDescription>
                                            Please allow camera access.
                                        </AlertDescription>
                                    </Alert>
                                </div>
                            )}
                        </div>
                        <DialogFooter>
                            <Button onClick={takePhoto} disabled={!hasCameraPermission}>Take Photo</Button>
                        </DialogFooter>
                    </DialogContent>
                </Dialog>
                
                <Dialog open={!!previewImage} onOpenChange={(open) => !open && setPreviewImage(null)}>
                    <DialogContent className="max-w-3xl">
                        <DialogHeader><DialogTitle>Prescription Preview</DialogTitle></DialogHeader>
                        {previewImage && <Image src={previewImage} alt="Prescription Preview" width={800} height={600} style={{ objectFit: 'contain', width: '100%', height: 'auto' }} />}
                    </DialogContent>
                </Dialog>
            </div>
        </TooltipProvider>
    );
}
