
"use client";

import { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Stethoscope, CheckCircle2, Loader2, User, ChevronDown, Upload, FlaskConical, Atom, CalendarIcon, BriefcaseMedical } from "lucide-react";
import type { Patient } from '@/lib/types';
import { format, startOfDay, endOfDay } from 'date-fns';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { db } from '@/lib/firebase';
import { collection, query, where, doc, updateDoc, Timestamp, getDocs, orderBy } from 'firebase/firestore';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';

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
}

const LAB_TESTS = ["CBC", "BMP", "CMP", "Lipid Panel", "TSH", "HbA1c"];
const RADIOLOGY_TESTS = {
    "CT Scan": "ctscan",
    "MRI": "mri",
    "PET-CT": "petct",
    "Ultrasound": "ultrasound"
};

export default function DoctorPage() {
    const [departments, setDepartments] = useState<Department[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [currentDate, setCurrentDate] = useState('');
    const [patientNotes, setPatientNotes] = useState<Record<string, Partial<Patient>>>({});
    const [activeAccordionItem, setActiveAccordionItem] = useState<string | null>(null);

    const { toast } = useToast();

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
                const doctorsInDept = allDoctors
                    .filter(d => d.department.toUpperCase() === deptName)
                    .map(d => ({
                        ...d,
                        patients: (patientsByDoctor[d.name.toUpperCase()] || []).sort((a,b) => a.patientName.localeCompare(b.patientName))
                    }));

                return { id: deptDoc.id, name: deptName, doctors: doctorsInDept };
            }).filter(d => d.doctors.some(doc => doc.patients.length > 0));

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
    
    const handleRadiologyScheduleChange = (patientId: string, testKey: string, schedule: 'IMMEDIATE' | 'PLANNED') => {
        const currentTestData = patientNotes[patientId]?.radiologyTests?.[testKey];
        const newTestData = { ...currentTestData, schedule };
        if (schedule === 'IMMEDIATE') {
            delete newTestData.date;
        }
        handleNoteChange(patientId, 'radiologyTests', { ...patientNotes[patientId]?.radiologyTests, [testKey]: newTestData });
    };
    
    const handleRadiologyDateChange = (patientId: string, testKey: string, date?: Date) => {
        const schedule = patientNotes[patientId]?.radiologyTests?.[testKey]?.schedule ?? 'PLANNED';
        const newDate = date ? Timestamp.fromDate(date) : undefined;
        handleNoteChange(patientId, 'radiologyTests', { ...patientNotes[patientId]?.radiologyTests, [testKey]: { schedule, date: newDate } });
    };

    const handleAdmissionChange = (patientId: string, type: 'medicalAdmission' | 'surgicalAdmission', field: 'schedule' | 'date', value: any) => {
        const currentAdmissionData = patientNotes[patientId]?.[type] || {};
        let newAdmissionData;

        if (field === 'schedule') {
            newAdmissionData = { ...currentAdmissionData, schedule: value };
            if (value === 'IMMEDIATE') {
                delete newAdmissionData.date;
            }
        } else { // date
            newAdmissionData = { ...currentAdmissionData, date: value ? Timestamp.fromDate(value) : undefined };
        }
        handleNoteChange(patientId, type, newAdmissionData);
    };


    const handleSave = async (patientId: string) => {
        if (!patientNotes[patientId]) {
            toast({ variant: "destructive", title: "No Changes", description: "No changes to save."});
            return;
        }
        const patientRef = doc(db, "patients", patientId);
        try {
            await updateDoc(patientRef, {
                ...patientNotes[patientId],
                status: 'COMPLETED'
            });
            toast({ title: 'Success', description: 'Patient record updated successfully.' });
            fetchData(); // Refetch to show updated status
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
            prescriptionNotes: patient.prescriptionNotes || '',
            labTests: patient.labTests || [],
            radiologyTests: patient.radiologyTests || {},
            medicalAdmission: patient.medicalAdmission || { schedule: 'PLANNED', date: undefined},
            surgicalAdmission: patient.surgicalAdmission || { schedule: 'PLANNED', date: undefined},
          }
        }))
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

            {departments.length === 0 ? (
                 <Card className="shadow-lg">
                   <CardHeader>
                     <CardTitle>Doctor's Rota</CardTitle>
                     <CardDescription>{currentDate}</CardDescription>
                   </CardHeader>
                   <CardContent className="text-center py-12">
                     <p className="text-muted-foreground">No patients scheduled for today.</p>
                   </CardContent>
                 </Card>
            ) : (
                <Tabs defaultValue={departments[0].id} className="w-full">
                    <TabsList className="grid w-full grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 h-auto">
                        {departments.map(dept => (
                            <TabsTrigger key={dept.id} value={dept.id}>{dept.name}</TabsTrigger>
                        ))}
                    </TabsList>
                    {departments.map(dept => (
                        <TabsContent key={dept.id} value={dept.id}>
                            <Accordion type="multiple" className="w-full space-y-4 pt-4">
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
                                            {doctor.patients.length > 0 ? doctor.patients.map(patient => (
                                                <Accordion key={patient.id} type="single" collapsible onValueChange={(value) => {
                                                    if (value) initializeNotes(patient);
                                                    setActiveAccordionItem(value);
                                                }}>
                                                    <Card className="mb-4 shadow-sm" >
                                                    <AccordionItem value={patient.id}>
                                                        <AccordionTrigger className="p-3 hover:no-underline text-sm font-medium">
                                                            <div className="flex items-center justify-between w-full">
                                                                <div className="flex items-center gap-2">
                                                                <User className="h-4 w-4 text-muted-foreground"/>
                                                                <span>{patient.patientName} ({patient.umrno})</span>
                                                                {patient.status === 'COMPLETED' && <CheckCircle2 className="h-4 w-4 text-green-600" />}
                                                                </div>
                                                                <Badge variant={patient.appointmentType === 'NEW' ? 'default' : 'secondary'}>{patient.appointmentType}</Badge>
                                                            </div>
                                                        </AccordionTrigger>
                                                        <AccordionContent className="p-4 border-t bg-secondary/20">
                                                            <div className="space-y-6">
                                                                
                                                                {/* Prescription */}
                                                                <div className="space-y-2">
                                                                    <Label className="font-semibold flex items-center gap-2"><Upload className="h-4 w-4" /> Prescription</Label>
                                                                    <Textarea 
                                                                        placeholder="Write prescription notes here..." 
                                                                        value={patientNotes[patient.id]?.prescriptionNotes}
                                                                        onChange={(e) => handleNoteChange(patient.id, 'prescriptionNotes', e.target.value)}
                                                                    />
                                                                    <Button variant="outline" size="sm"><Upload className="mr-2 h-4 w-4" /> Upload Document</Button>
                                                                </div>

                                                                {/* Lab Tests */}
                                                                <div className="space-y-3">
                                                                    <Label className="font-semibold flex items-center gap-2"><FlaskConical className="h-4 w-4" /> Lab Tests</Label>
                                                                    <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                                                                        {LAB_TESTS.map(test => (
                                                                            <div key={test} className="flex items-center gap-2">
                                                                                <Checkbox 
                                                                                    id={`${patient.id}-${test}`} 
                                                                                    checked={(patientNotes[patient.id]?.labTests || []).includes(test)}
                                                                                    onCheckedChange={(checked) => {
                                                                                        const currentTests = patientNotes[patient.id]?.labTests || [];
                                                                                        const newTests = checked ? [...currentTests, test] : currentTests.filter(t => t !== test);
                                                                                        handleNoteChange(patient.id, 'labTests', newTests);
                                                                                    }}
                                                                                />
                                                                                <Label htmlFor={`${patient.id}-${test}`} className="text-sm font-normal">{test}</Label>
                                                                            </div>
                                                                        ))}
                                                                    </div>
                                                                </div>

                                                                {/* Radiology Tests */}
                                                                <div className="space-y-3">
                                                                    <Label className="font-semibold flex items-center gap-2"><Atom className="h-4 w-4" /> Radiology</Label>
                                                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4">
                                                                    {Object.entries(RADIOLOGY_TESTS).map(([testName, testKey]) => (
                                                                        <div key={testKey} className="space-y-2 p-2 rounded-md border bg-background">
                                                                            <Label className="font-medium text-sm">{testName}</Label>
                                                                            <RadioGroup 
                                                                                value={patientNotes[patient.id]?.radiologyTests?.[testKey]?.schedule || 'PLANNED'}
                                                                                onValueChange={(val: 'IMMEDIATE' | 'PLANNED') => handleRadiologyScheduleChange(patient.id, testKey, val)} 
                                                                                className="flex gap-4">
                                                                                <div className="flex items-center space-x-2"><RadioGroupItem value="IMMEDIATE" id={`${patient.id}-${testKey}-imm`} /><Label htmlFor={`${patient.id}-${testKey}-imm`} className="font-normal text-xs">Immediate</Label></div>
                                                                                <div className="flex items-center space-x-2"><RadioGroupItem value="PLANNED" id={`${patient.id}-${testKey}-pln`} /><Label htmlFor={`${patient.id}-${testKey}-pln`} className="font-normal text-xs">Planned</Label></div>
                                                                            </RadioGroup>
                                                                            {patientNotes[patient.id]?.radiologyTests?.[testKey]?.schedule !== 'IMMEDIATE' && (
                                                                                <Popover>
                                                                                    <PopoverTrigger asChild>
                                                                                        <Button variant={"outline"} className={cn("w-full justify-start text-left font-normal h-8 text-xs", !patientNotes[patient.id]?.radiologyTests?.[testKey]?.date && "text-muted-foreground")}>
                                                                                            <CalendarIcon className="mr-2 h-3 w-3" />
                                                                                            {patientNotes[patient.id]?.radiologyTests?.[testKey]?.date ? format(patientNotes[patient.id]!.radiologyTests![testKey]!.date!.toDate(), "PPP") : <span>Pick a date</span>}
                                                                                        </Button>
                                                                                    </PopoverTrigger>
                                                                                    <PopoverContent className="w-auto p-0"><Calendar mode="single" selected={patientNotes[patient.id]?.radiologyTests?.[testKey]?.date?.toDate()} onSelect={(date) => handleRadiologyDateChange(patient.id, testKey, date)} initialFocus /></PopoverContent>
                                                                                </Popover>
                                                                            )}
                                                                        </div>
                                                                    ))}
                                                                    </div>
                                                                </div>
                                                                
                                                                {/* Admissions */}
                                                                <div className="space-y-3">
                                                                    <Label className="font-semibold flex items-center gap-2"><BriefcaseMedical className="h-4 w-4" /> Admission</Label>
                                                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                                                        { (['medicalAdmission', 'surgicalAdmission'] as const).map(type => (
                                                                            <div key={type} className="space-y-2 p-2 rounded-md border bg-background">
                                                                                <Label className="font-medium text-sm capitalize">{type.replace('Admission', ' Admission')}</Label>
                                                                                <RadioGroup value={patientNotes[patient.id]?.[type]?.schedule || 'PLANNED'} onValueChange={(val: 'IMMEDIATE' | 'PLANNED') => handleAdmissionChange(patient.id, type, 'schedule', val)} className="flex gap-4">
                                                                                    <div className="flex items-center space-x-2"><RadioGroupItem value="IMMEDIATE" id={`${patient.id}-${type}-imm`} /><Label htmlFor={`${patient.id}-${type}-imm`} className="font-normal text-xs">Immediate</Label></div>
                                                                                    <div className="flex items-center space-x-2"><RadioGroupItem value="PLANNED" id={`${patient.id}-${type}-pln`} /><Label htmlFor={`${patient.id}-${type}-pln`} className="font-normal text-xs">Planned</Label></div>
                                                                                </RadioGroup>
                                                                                {patientNotes[patient.id]?.[type]?.schedule !== 'IMMEDIATE' && (
                                                                                    <Popover>
                                                                                        <PopoverTrigger asChild><Button variant={"outline"} className={cn("w-full justify-start text-left font-normal h-8 text-xs", !patientNotes[patient.id]?.[type]?.date && "text-muted-foreground")}><CalendarIcon className="mr-2 h-3 w-3" />{patientNotes[patient.id]?.[type]?.date ? format(patientNotes[patient.id]![type]!.date!.toDate(), "PPP") : <span>Pick a date</span>}</Button></PopoverTrigger>
                                                                                        <PopoverContent className="w-auto p-0"><Calendar mode="single" selected={patientNotes[patient.id]?.[type]?.date?.toDate()} onSelect={(date) => handleAdmissionChange(patient.id, type, 'date', date)} initialFocus /></PopoverContent>
                                                                                    </Popover>
                                                                                )}
                                                                            </div>
                                                                        ))}
                                                                    </div>
                                                                </div>

                                                                <div className="flex justify-end">
                                                                    <Button size="sm" onClick={() => handleSave(patient.id)}>
                                                                        <CheckCircle2 className="mr-2 h-4 w-4" /> Save & Mark as Completed
                                                                    </Button>
                                                                </div>
                                                            </div>
                                                        </AccordionContent>
                                                    </AccordionItem>
                                                    </Card>
                                                </Accordion>
                                            )) : <p className="text-sm text-center text-muted-foreground p-4">No patients for this doctor today.</p>}
                                        </AccordionContent>
                                    </AccordionItem>
                                    </Card>
                                ))}
                            </Accordion>
                        </TabsContent>
                    ))}
                </Tabs>
            )}
        </div>
    );
}
