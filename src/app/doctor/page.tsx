
"use client";

import { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Stethoscope, CheckCircle2, Loader2, User, Upload, FlaskConical, Atom, Pill, Camera, CalendarIcon, Hospital, Scissors, Eye } from "lucide-react";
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
}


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

                const doctorsInDept = allDoctors
                    .filter(d => d.department.toUpperCase() === deptName && patientsByDoctor[d.name.toUpperCase()]?.length > 0)
                    .map(d => {
                        const doctorPatients = (patientsByDoctor[d.name.toUpperCase()] || []).sort((a,b) => a.patientName.localeCompare(b.patientName));
                        doctorPatients.forEach(p => {
                            if (p.status === 'COMPLETED') completedCount++;
                            else pendingCount++;
                        });
                        return {
                            ...d,
                            patients: doctorPatients
                        }
                    });

                return { id: deptDoc.id, name: deptName, doctors: doctorsInDept, completedCount, pendingCount };
            }).filter(d => d.doctors.length > 0);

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

    const handlePlanChange = <K extends 'radiology' | 'medicalAdmission' | 'surgicalAdmission' | 'labTests'>(
        patientId: string,
        field: K,
        subField: 'status' | 'date',
        value: 'IMMEDIATE' | 'PLANNED' | Date | undefined | null
    ) => {
        setPatientNotes(prev => {
            const currentPlan = prev[patientId]?.[field] || { status: 'IMMEDIATE', date: null };
            let updatedStatus: any = value;
            if (subField === 'status' && (value === 'IMMEDIATE' || value === 'PLANNED')) {
                updatedStatus = 'REQUESTED'; // Backend status
            }

            const updatedPlan = {
                ...currentPlan,
                [subField]: subField === 'status' ? updatedStatus : value,
                // Store the frontend-facing status separately if needed, or handle it in the UI
                _ui_status: subField === 'status' ? value : currentPlan._ui_status,
                ...(subField === 'status' && value === 'IMMEDIATE' && { date: null })
            };
            
             if (subField === 'status') {
                if (value === 'IMMEDIATE' || value === 'PLANNED') {
                    const planObject = {
                        status: 'REQUESTED' as const,
                        date: value === 'PLANNED' ? null : null,
                         _ui_status: value
                    };
                    return {
                        ...prev,
                        [patientId]: {
                            ...prev[patientId],
                            [field]: planObject
                        }
                    };
                }
            }
            if (subField === 'date') {
                 const newPlan = {
                    ...(prev[patientId]?.[field] || { status: 'REQUESTED', _ui_status: 'PLANNED'}),
                    date: value
                };
                 return {
                    ...prev,
                    [patientId]: {
                        ...prev[patientId],
                        [field]: newPlan
                    }
                };
            }
            
            return { ...prev };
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
        if (!patientNotes[patientId]) {
            toast({ variant: "destructive", title: "No Changes", description: "No changes to save."});
            return;
        }

        const patientData = patientNotes[patientId];
        
        // Default to COMPLETED, but if any plan is requested, it becomes PENDING.
        let newStatus: 'COMPLETED' | 'PENDING' = 'COMPLETED';

        if (patientData?.labTests?.status === 'REQUESTED' || patientData?.radiology?.status === 'REQUESTED' || patientData?.medicalAdmission?.status === 'REQUESTED' || patientData?.surgicalAdmission?.status === 'REQUESTED' ) {
            newStatus = 'PENDING';
        } else if (
            (patientData?.labTests?.status === 'COMPLETED' || patientData?.radiology?.status === 'COMPLETED') &&
            patientData?.status !== 'COMPLETED' // Already marked as completed by Lab/Radiology
        ) {
            newStatus = 'PENDING'; // It's back for review, so it's pending for the doctor.
        }


        const patientRef = doc(db, "patients", patientId);
        try {
            await updateDoc(patientRef, {
                ...patientData,
                status: newStatus
            });
            toast({ title: 'Success', description: 'Patient record updated successfully.' });
            fetchData(); 
        } catch (error) {
            console.error("Failed to update patient record:", error);
            toast({ variant: 'destructive', title: 'Error', description: 'Failed to save patient record.' });
        }
    };
    
    const initializeNotes = (patient: Patient) => {
      if (!patientNotes[patient.id]) {
        setPatientNotes(prev => ({
          ...prev,
          [patient.id]: {
            pharmacy: patient.pharmacy || false,
            labTests: patient.labTests || null,
            prescriptionImages: patient.prescriptionImages || [null, null],
            radiology: patient.radiology || null,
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
    }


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
                        <AccordionItem value={dept.id}>
                            <AccordionTrigger className="p-4 hover:no-underline hover:bg-secondary/50 rounded-t-lg text-lg">
                                <div className="flex justify-between w-full items-center">
                                    <p className="font-semibold text-primary">{dept.name}</p>
                                    <div className="flex gap-2">
                                        <Badge variant="secondary" className="bg-green-100 text-green-800">Completed: {dept.completedCount}</Badge>
                                        <Badge variant="destructive">Pending: {dept.pendingCount}</Badge>
                                    </div>
                                </div>
                            </AccordionTrigger>
                            <AccordionContent className="p-4 border-t">
                                <Accordion type="multiple" className="w-full space-y-4">
                                    {dept.doctors.map(doctor => (
                                        <Card key={doctor.id}>
                                            <AccordionItem value={doctor.id}>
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
                                                            <AccordionItem value={patient.id}>
                                                                <AccordionTrigger className="p-3 hover:no-underline text-sm font-medium">
                                                                    <div className="flex items-center justify-between w-full">
                                                                        <div className="flex items-center gap-2">
                                                                            <User className="h-4 w-4 text-muted-foreground"/>
                                                                            <span>{patient.patientName} ({patient.umrno})</span>
                                                                            {patient.status === 'COMPLETED' && <Badge variant="secondary" className="bg-green-100 text-green-800">Completed</Badge>}
                                                                            {patient.status === 'PENDING' && <Badge variant="destructive">Pending</Badge>}
                                                                        </div>
                                                                        <Badge variant={patient.appointmentType === 'NEW' ? 'default' : 'secondary'}>{patient.appointmentType}</Badge>
                                                                    </div>
                                                                </AccordionTrigger>
                                                                <AccordionContent className="p-4 border-t bg-secondary/20">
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
                                                                                                    <Button variant="destructive" size="icon" className="h-8 w-8" disabled={patient.status === 'COMPLETED'} onClick={() => handlePhotoChange(patient.id, slot as 0 | 1, null)}>X</Button>
                                                                                                </div>
                                                                                            </div>
                                                                                         ) : (
                                                                                            <div className="flex gap-2 items-center">
                                                                                                <Button variant="outline" size="sm" onClick={() => openCameraForPatient(patient.id, slot as 0 | 1)} disabled={patient.status === 'COMPLETED'}><Camera className="mr-2 h-4 w-4"/> Camera</Button>
                                                                                                <Button asChild variant="outline" size="sm" disabled={patient.status === 'COMPLETED'}>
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
                                                                                    disabled={patient.status === 'COMPLETED'}
                                                                                />
                                                                                <Label htmlFor={`${patient.id}-pharmacy`} className="text-sm font-semibold flex items-center gap-2"><Pill className="h-4 w-4" /> Issue from Pharmacy</Label>
                                                                            </div>
                                                                        </div>
                                                                        
                                                                        {[
                                                                            { id: 'labTests', title: 'Lab Tests', icon: FlaskConical, field: 'labTests' as const },
                                                                            { id: 'radiology', title: 'Radiology', icon: Atom, field: 'radiology' as const },
                                                                            { id: 'medicalAdmission', title: 'Medical Admission', icon: Hospital, field: 'medicalAdmission' as const },
                                                                            { id: 'surgicalAdmission', title: 'Surgical Admission', icon: Scissors, field: 'surgicalAdmission' as const },
                                                                        ].map(plan => (
                                                                            <div key={plan.id} className="space-y-3">
                                                                                <Label className="font-semibold flex items-center gap-2"><plan.icon className="h-4 w-4" /> {plan.title}</Label>
                                                                                <RadioGroup
                                                                                    value={(patientNotes[patient.id]?.[plan.field] as any)?._ui_status || ''}
                                                                                    onValueChange={(value) => handlePlanChange(patient.id, plan.field, 'status', value as 'IMMEDIATE' | 'PLANNED')}
                                                                                    className="flex gap-4"
                                                                                    disabled={patient.status === 'COMPLETED'}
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
                                                                                {(patientNotes[patient.id]?.[plan.field] as any)?._ui_status === 'PLANNED' && (
                                                                                    <Popover>
                                                                                        <PopoverTrigger asChild>
                                                                                            <Button
                                                                                                variant={"outline"}
                                                                                                className={cn("w-[240px] pl-3 text-left font-normal", !(patientNotes[patient.id]?.[plan.field] as any)?.date && "text-muted-foreground")}
                                                                                                disabled={patient.status === 'COMPLETED'}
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
                                                                                                disabled={(date) => date < new Date() || patient.status === 'COMPLETED'}
                                                                                                initialFocus
                                                                                            />
                                                                                        </PopoverContent>
                                                                                    </Popover>
                                                                                )}
                                                                            </div>
                                                                        ))}


                                                                        <div className="flex justify-end">
                                                                            <Button size="sm" onClick={() => handleSave(patient.id)} disabled={patient.status === 'COMPLETED'}>
                                                                                <CheckCircle2 className="mr-2 h-4 w-4" /> Save & Update Status
                                                                            </Button>
                                                                        </div>
                                                                    </div>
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
