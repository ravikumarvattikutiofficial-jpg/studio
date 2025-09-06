
"use client";

import { useState, useEffect, useCallback, useMemo } from 'react';
import { db } from '@/lib/firebase';
import { collection, query, where, getDocs, doc, updateDoc, Timestamp, orderBy } from 'firebase/firestore';
import type { Patient, Plan } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { Loader2, ClipboardCheck, CheckCircle, XCircle, Search, X } from 'lucide-react';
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
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { format, startOfDay, endOfDay } from 'date-fns';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { DateRangePicker } from '@/components/date-range-picker';
import { DateRange } from 'react-day-picker';
import { Textarea } from '@/components/ui/textarea';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

const getTodaysDateRange = (): DateRange => {
    const todayStart = startOfDay(new Date());
    const todayEnd = endOfDay(new Date());
    return { from: todayStart, to: todayEnd };
};

const ADMISSION_STATUSES = ['REQUESTED', 'ADMITTED', 'CANCELLED'];

export default function AdmissionDeskPage() {
    const [admissionRequests, setAdmissionRequests] = useState<Patient[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [dateRange, setDateRange] = useState<DateRange | undefined>(getTodaysDateRange());
    const [remarks, setRemarks] = useState<Record<string, string>>({});
    const { toast } = useToast();

    const fetchAdmissionRequests = useCallback(async (range?: DateRange) => {
        setIsLoading(true);
        try {
            const todayStart = Timestamp.fromDate(startOfDay(new Date()));
            const todayEnd = Timestamp.fromDate(endOfDay(new Date()));
            // Immediate admissions are based on today's registration, where admission date is not set
            const immediateMedQuery = query(
                collection(db, "patients"),
                where("registeredAt", ">=", todayStart),
                where("registeredAt", "<=", todayEnd),
                where("medicalAdmission.status", "in", ADMISSION_STATUSES),
                where("medicalAdmission.date", "==", null)
            );
             const immediateSurgQuery = query(
                collection(db, "patients"),
                where("registeredAt", ">=", todayStart),
                where("registeredAt", "<=", todayEnd),
                where("surgicalAdmission.status", "in", ADMISSION_STATUSES),
                where("surgicalAdmission.date", "==", null)
            );

            // Planned admissions are based on the selected date range for the admission itself
            let plannedMedQuery, plannedSurgQuery;
            if (range?.from) {
                const rangeStart = Timestamp.fromDate(startOfDay(range.from));
                const rangeEnd = Timestamp.fromDate(endOfDay(range.to || range.from));
                plannedMedQuery = query(
                    collection(db, "patients"),
                    where("medicalAdmission.date", ">=", rangeStart),
                    where("medicalAdmission.date", "<=", rangeEnd)
                );
                plannedSurgQuery = query(
                    collection(db, "patients"),
                    where("surgicalAdmission.date", ">=", rangeStart),
                    where("surgicalAdmission.date", "<=", rangeEnd)
                );
            }

            const queries = [getDocs(immediateMedQuery), getDocs(immediateSurgQuery)];
            if(plannedMedQuery) queries.push(getDocs(plannedMedQuery));
            if(plannedSurgQuery) queries.push(getDocs(plannedSurgQuery));

            const snapshots = await Promise.all(queries);

            const requestsMap = new Map<string, Patient>();
            snapshots.forEach((snapshot, index) => {
                snapshot.docs.forEach(doc => {
                    if (!requestsMap.has(doc.id)) {
                        const data = doc.data();
                        
                        // For planned queries, we need to filter by status on the client
                        if (index >= 2) { // 0, 1 are immediate queries, 2, 3 are planned
                            const isMedical = index === 2;
                            const admissionData = isMedical ? data.medicalAdmission : data.surgicalAdmission;
                            if (!admissionData || !ADMISSION_STATUSES.includes(admissionData.status)) {
                                return; // Skip if status is not relevant
                            }
                        }

                        requestsMap.set(doc.id, { 
                            id: doc.id, 
                            ...data,
                            registeredAt: (data.registeredAt as Timestamp).toDate()
                        } as Patient);
                    }
                })
            });

            const requests = Array.from(requestsMap.values())
                .sort((a,b) => (a.registeredAt as Date).getTime() - (b.registeredAt as Date).getTime());
            
            setAdmissionRequests(requests);
        } catch (error) {
            console.error("Error fetching admission requests:", error);
            toast({ variant: 'destructive', title: 'Error', description: 'Failed to fetch admission requests. You might need to create an index in Firestore.' });
        } finally {
            setIsLoading(false);
        }
    }, [toast]);

    useEffect(() => {
        fetchAdmissionRequests(dateRange);
    }, [fetchAdmissionRequests, dateRange]);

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
            fetchAdmissionRequests(dateRange);
        } catch (error) {
            console.error(`Error updating admission request to ${newStatus}:`, error);
            toast({ variant: 'destructive', title: 'Error', description: 'Failed to update admission request.' });
        }
    };
    
    const renderAdmissionRow = (patient: Patient, admissionType: 'medicalAdmission' | 'surgicalAdmission') => {
        const admission = patient[admissionType] as Plan | null;
        if (!admission || !ADMISSION_STATUSES.includes(admission.status as string)) return null;

        const currentStatus = admission.status;
        const isActionable = currentStatus === 'REQUESTED';

        return (
            <TableRow key={`${patient.id}-${admissionType}`}>
                <TableCell className="font-medium">{patient.umrno}</TableCell>
                <TableCell>{patient.patientName}</TableCell>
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
                <TableCell className="text-right">
                    <Popover>
                        <PopoverTrigger asChild>
                            <Button variant="outline" size="sm" disabled={!isActionable}>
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
                                    <Button size="sm" className="w-full" onClick={() => handleUpdateRequest(patient.id, admissionType, 'ADMITTED')}>
                                        <CheckCircle className="mr-2 h-4 w-4" /> Admit
                                    </Button>
                                    <Button variant="destructive" size="sm" className="w-full" onClick={() => handleUpdateRequest(patient.id, admissionType, 'CANCELLED')}>
                                        <XCircle className="mr-2 h-4 w-4" /> Cancel
                                    </Button>
                                </div>
                            </div>
                        </PopoverContent>
                    </Popover>
                </TableCell>
            </TableRow>
        );
    };
    
    const filteredRequests = useMemo(() => {
        return admissionRequests.filter(p => 
            (p.medicalAdmission && ADMISSION_STATUSES.includes(p.medicalAdmission.status as string)) ||
            (p.surgicalAdmission && ADMISSION_STATUSES.includes(p.surgicalAdmission.status as string))
        );
    }, [admissionRequests]);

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
                        <Button onClick={() => fetchAdmissionRequests(dateRange)}>
                            <Search className="mr-2 h-4 w-4" /> Search
                        </Button>
                         <Button variant="outline" onClick={() => setDateRange(getTodaysDateRange())}>
                            <X className="mr-2 h-4 w-4" /> Clear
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
                                    <TableHead>Doctor</TableHead>
                                    <TableHead>Type</TableHead>
                                    <TableHead>Date</TableHead>
                                    <TableHead>Status</TableHead>
                                    <TableHead className="text-right">Actions</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {filteredRequests.map(patient => (
                                    <>
                                        {renderAdmissionRow(patient, 'medicalAdmission')}
                                        {renderAdmissionRow(patient, 'surgicalAdmission')}
                                    </>
                                ))}
                            </TableBody>
                        </Table>
                    )}
                </CardContent>
            </Card>
        </div>
    );
}
