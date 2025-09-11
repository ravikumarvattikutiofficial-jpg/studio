
"use client";

import { useState, useEffect, useCallback, useMemo } from 'react';
import { db } from '@/lib/firebase';
import { collection, query, where, getDocs, doc, updateDoc, Timestamp, orderBy } from 'firebase/firestore';
import type { Patient, Plan } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { Loader2, ClipboardCheck, CheckCircle, XCircle, Save } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { format, startOfDay, endOfDay, isWithinInterval } from 'date-fns';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { DateRangePicker } from '@/components/date-range-picker';
import { DateRange } from 'react-day-picker';
import { Textarea } from '@/components/ui/textarea';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import React from 'react';

const getTodaysDateRange = (): DateRange => {
    const todayStart = startOfDay(new Date());
    const todayEnd = endOfDay(new Date());
    return { from: todayStart, to: todayEnd };
};

const ADMISSION_STATUSES = ['REQUESTED', 'ADMITTED', 'CANCELLED'];

export default function AdmissionDeskPage() {
    const [allAdmissionRequests, setAllAdmissionRequests] = useState<Patient[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [dateRange, setDateRange] = useState<DateRange | undefined>(getTodaysDateRange());
    const [remarks, setRemarks] = useState<Record<string, string>>({});
    const { toast } = useToast();

    const fetchAdmissionRequests = useCallback(async () => {
        setIsLoading(true);
        try {
            const medicalQuery = query(collection(db, "patients"), where("medicalAdmission", "!=", null));
            const surgicalQuery = query(collection(db, "patients"), where("surgicalAdmission", "!=", null));
            
            const [medicalSnapshot, surgicalSnapshot] = await Promise.all([
                getDocs(medicalQuery),
                getDocs(surgicalQuery)
            ]);

            const requestsMap = new Map<string, Patient>();

            const processSnapshot = (snapshot: any) => {
                 snapshot.docs.forEach((doc: any) => {
                    if (!requestsMap.has(doc.id)) {
                        const data = doc.data();
                         requestsMap.set(doc.id, { 
                            id: doc.id, 
                            ...data,
                            registeredAt: (data.registeredAt as Timestamp).toDate().toISOString()
                        } as Patient);
                    }
                });
            }

            processSnapshot(medicalSnapshot);
            processSnapshot(surgicalSnapshot);
            
             const statusOrder = { 'REQUESTED': 0, 'ADMITTED': 1, 'CANCELLED': 2 };

            const requests = Array.from(requestsMap.values())
                .sort((a,b) => {
                    const statusA_med = a.medicalAdmission ? statusOrder[a.medicalAdmission.status!] ?? 3 : 3;
                    const statusB_med = b.medicalAdmission ? statusOrder[b.medicalAdmission.status!] ?? 3 : 3;
                    const statusA_surg = a.surgicalAdmission ? statusOrder[a.surgicalAdmission.status!] ?? 3 : 3;
                    const statusB_surg = b.surgicalAdmission ? statusOrder[b.surgicalAdmission.status!] ?? 3 : 3;
                    
                    const minStatusA = Math.min(statusA_med, statusA_surg);
                    const minStatusB = Math.min(statusB_med, statusB_surg);

                    if (minStatusA !== minStatusB) {
                        return minStatusA - minStatusB;
                    }
                    
                    return new Date(b.registeredAt as string).getTime() - new Date(a.registeredAt as string).getTime()
                });
            
            setAllAdmissionRequests(requests);

        } catch (error) {
            console.error("Error fetching admission requests:", error);
            toast({ variant: 'destructive', title: 'Error', description: 'Failed to fetch admission requests. You might need to create an index in Firestore.' });
        } finally {
            setIsLoading(false);
        }
    }, [toast]);

    useEffect(() => {
        fetchAdmissionRequests();
    }, [fetchAdmissionRequests]);

    const handleSaveRemarks = async (
        patientId: string,
        admissionType: 'medicalAdmission' | 'surgicalAdmission'
    ) => {
        const patientRef = doc(db, 'patients', patientId);
        try {
            const currentRemarks = remarks[patientId] || '';
            await updateDoc(patientRef, {
                [`${admissionType}.remarks`]: currentRemarks,
            });
            toast({ title: 'Success', description: 'Remarks saved successfully.' });
            fetchAdmissionRequests(); // Refetch to show updated remarks in the table
        } catch (error) {
            console.error('Error saving remarks:', error);
            toast({ variant: 'destructive', title: 'Error', description: 'Failed to save remarks.' });
        }
    };

    const handleUpdateRequest = async (
        patientId: string, 
        admissionType: 'medicalAdmission' | 'surgicalAdmission',
        newStatus: 'ADMITTED' | 'CANCELLED'
    ) => {
        const patientRef = doc(db, 'patients', patientId);
        try {
            const currentRemarks = remarks[patientId] || '';
            await updateDoc(patientRef, {
                [`${admissionType}.status`]: newStatus,
                [`${admissionType}.remarks`]: currentRemarks,
            });

            toast({
                title: 'Success',
                description: `Admission request has been updated to ${newStatus.toLowerCase()}.`,
            });
            fetchAdmissionRequests();
        } catch (error) {
            console.error(`Error updating admission request to ${newStatus}:`, error);
            toast({ variant: 'destructive', title: 'Error', description: 'Failed to update admission request.' });
        }
    };
    
    const filteredRequests = useMemo(() => {
        return allAdmissionRequests.filter(patient => {
            const checkAdmission = (admission: Plan | null | undefined) => {
                if (!admission || !ADMISSION_STATUSES.includes(admission.status as string)) {
                    return false;
                }
                
                const registeredAtDate = new Date(patient.registeredAt as string);

                // Immediate admissions (no date) are always checked against today if no date range is set
                if (!admission.date && !dateRange?.from) {
                     const today = new Date();
                    return isWithinInterval(registeredAtDate, {
                        start: startOfDay(today),
                        end: endOfDay(today)
                    });
                }
                
                // Planned admissions or immediate admissions with a date range are checked against the selected date range
                if (dateRange?.from) {
                    const checkDate = admission.date ? (admission.date as Timestamp).toDate() : registeredAtDate;
                     return isWithinInterval(checkDate, {
                        start: startOfDay(dateRange.from),
                        end: endOfDay(dateRange.to || dateRange.from)
                    });
                }
                
                return true;
            };

            return checkAdmission(patient.medicalAdmission) || checkAdmission(patient.surgicalAdmission);
        });
    }, [allAdmissionRequests, dateRange]);


    const renderAdmissionRow = (patient: Patient, admissionType: 'medicalAdmission' | 'surgicalAdmission') => {
        const admission = patient[admissionType] as Plan | null;
        if (!admission || !ADMISSION_STATUSES.includes(admission.status as string)) return null;

        const currentStatus = admission.status;
        const isActionable = currentStatus === 'REQUESTED';

        const registeredAtDate = new Date(patient.registeredAt as string);
        const checkDate = admission.date ? (admission.date as Timestamp).toDate() : registeredAtDate;
        
        if (dateRange?.from && !isWithinInterval(checkDate, { start: startOfDay(dateRange.from), end: endOfDay(dateRange.to || dateRange.from) })) {
            return null;
        }

        return (
            <TableRow key={`${patient.id}-${admissionType}`}>
                <TableCell className="font-medium">{patient.umrno}</TableCell>
                <TableCell>{patient.patientName}</TableCell>
                <TableCell>{patient.contactNumber}</TableCell>
                <TableCell>Dr. {patient.doctorName}</TableCell>
                <TableCell>{admissionType === 'medicalAdmission' ? 'Medical' : 'Surgical'}</TableCell>
                 <TableCell>
                    {admission.date ? format((admission.date as Timestamp).toDate(), 'PPP') : 'Immediate'}
                </TableCell>
                <TableCell>
                    <Badge variant={
                        currentStatus === 'REQUESTED' ? 'destructive' : 
                        currentStatus === 'ADMITTED' ? 'default' : 'secondary'
                    }>
                        {currentStatus === 'REQUESTED' ? 'PENDING' : currentStatus}
                    </Badge>
                </TableCell>
                <TableCell className="max-w-[200px] truncate">{admission.remarks}</TableCell>
                <TableCell className="text-right">
                    <Popover>
                        <PopoverTrigger asChild>
                            <Button variant="outline" size="sm" >
                                Update
                            </Button>
                        </PopoverTrigger>
                        <PopoverContent className="w-80">
                            <div className="grid gap-4">
                                <div className="space-y-2">
                                    <h4 className="font-medium leading-none">Update Status</h4>
                                    <p className="text-sm text-muted-foreground">
                                        Set the status and add remarks for {patient.patientName}.
                                    </p>
                                </div>
                                <Textarea 
                                    placeholder="Add remarks..."
                                    value={remarks[patient.id] || admission.remarks || ''}
                                    onChange={(e) => setRemarks(prev => ({...prev, [patient.id]: e.target.value}))}
                                />
                                <div className="flex gap-2">
                                     <Button size="sm" variant="outline" className="flex-1" onClick={() => handleSaveRemarks(patient.id, admissionType)}>
                                        <Save className="mr-2 h-4 w-4" /> Save Remarks
                                    </Button>
                                </div>
                                {isActionable && (
                                     <div className="flex gap-2">
                                        <Button size="sm" className="w-full" onClick={() => handleUpdateRequest(patient.id, admissionType, 'ADMITTED')}>
                                            <CheckCircle className="mr-2 h-4 w-4" /> Admit
                                        </Button>
                                        <Button variant="destructive" size="sm" className="w-full" onClick={() => handleUpdateRequest(patient.id, admissionType, 'CANCELLED')}>
                                            <XCircle className="mr-2 h-4 w-4" /> Cancel
                                        </Button>
                                    </div>
                                )}
                            </div>
                        </PopoverContent>
                    </Popover>
                </TableCell>
            </TableRow>
        );
    };

    return (
        <div className="space-y-6">
            <Card className="shadow-lg">
                <CardHeader>
                    <CardTitle className="flex items-center gap-3 text-xl font-headline">
                        <ClipboardCheck className="w-7 h-7 text-primary" />
                        Admission Desk
                    </CardTitle>
                    <CardDescription>
                        Manage all admission requests. Use the date picker to view planned admissions.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                     <div className="flex items-center gap-2">
                        <DateRangePicker date={dateRange} onDateChange={setDateRange} />
                         <Button variant="outline" onClick={() => setDateRange(getTodaysDateRange())}>
                            Today
                        </Button>
                    </div>
                </CardContent>
            </Card>

            <Card>
                <CardContent className="p-0">
                     {isLoading ? (
                         <div className="flex justify-center items-center p-12">
                             <Loader2 className="w-8 h-8 animate-spin text-primary" />
                         </div>
                     ) : filteredRequests.length === 0 ? (
                         <div className="p-12 text-center text-muted-foreground">
                            No admission requests for the selected dates.
                        </div>
                    ) : (
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>UMR No.</TableHead>
                                    <TableHead>Patient Name</TableHead>
                                    <TableHead>Contact No.</TableHead>
                                    <TableHead>Doctor</TableHead>
                                    <TableHead>Type</TableHead>
                                    <TableHead>Date</TableHead>
                                    <TableHead>Status</TableHead>
                                    <TableHead>Remarks</TableHead>
                                    <TableHead className="text-right">Actions</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {filteredRequests.map(patient => (
                                    <React.Fragment key={patient.id}>
                                        {renderAdmissionRow(patient, 'medicalAdmission')}
                                        {renderAdmissionRow(patient, 'surgicalAdmission')}
                                    </React.Fragment>
                                ))}
                            </TableBody>
                        </Table>
                    )}
                </CardContent>
            </Card>
        </div>
    );
}

    