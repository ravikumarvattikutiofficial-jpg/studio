
"use client";

import { useState, useEffect, useCallback } from 'react';
import { db } from '@/lib/firebase';
import { collection, query, where, getDocs, doc, updateDoc, Timestamp, orderBy } from 'firebase/firestore';
import type { Patient } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { Loader2, FlaskConical, CheckCircle, XCircle } from 'lucide-react';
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

export default function LabPage() {
    const [labRequests, setLabRequests] = useState<Patient[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const { toast } = useToast();

    const fetchLabRequests = useCallback(async () => {
        setIsLoading(true);
        try {
            const todayStart = Timestamp.fromDate(startOfDay(new Date()));
            const todayEnd = Timestamp.fromDate(endOfDay(new Date()));

            const q = query(
                collection(db, "patients"),
                where("registeredAt", ">=", todayStart),
                where("registeredAt", "<=", todayEnd)
            );
            const querySnapshot = await getDocs(q);

            const statusOrder = { 'REQUESTED': 0, 'COMPLETED': 1, 'CANCELLED': 2 };

            const requests = querySnapshot.docs
                .map(doc => {
                    const data = doc.data();
                    return { 
                        id: doc.id, 
                        ...data,
                        registeredAt: (data.registeredAt as Timestamp).toDate()
                    } as Patient;
                })
                .filter(patient => patient.labTests)
                .sort((a,b) => {
                    const statusA = statusOrder[a.labTests?.status!] ?? 3;
                    const statusB = statusOrder[b.labTests?.status!] ?? 3;
                     if (statusA !== statusB) {
                        return statusA - statusB;
                    }
                    return (a.registeredAt as Date).getTime() - (b.registeredAt as Date).getTime();
                });
            
            setLabRequests(requests);
        } catch (error) {
            console.error("Error fetching lab requests:", error);
            toast({ variant: 'destructive', title: 'Error', description: 'Failed to fetch lab requests.' });
        } finally {
            setIsLoading(false);
        }
    }, [toast]);

    useEffect(() => {
        fetchLabRequests();
    }, [fetchLabRequests]);

    const handleUpdateRequest = async (patientId: string, newStatus: 'COMPLETED' | 'CANCELLED') => {
        const patientRef = doc(db, 'patients', patientId);
        try {
            const updates: any = {
                'labTests.status': newStatus,
            };
            
            await updateDoc(patientRef, updates);

            toast({
                title: 'Success',
                description: `Lab request has been ${newStatus.toLowerCase()}.`,
            });
            fetchLabRequests();
        } catch (error) {
            console.error(`Error updating lab request to ${newStatus}:`, error);
            toast({ variant: 'destructive', title: 'Error', description: 'Failed to update lab request.' });
        }
    };
    
    if (isLoading) {
        return (
            <div className="flex flex-col items-center justify-center gap-4 py-16 text-muted-foreground">
                <Loader2 className="w-10 h-10 animate-spin text-primary" />
                <p>Loading today's lab requests...</p>
            </div>
        );
    }
    
    return (
        <div className="space-y-6">
            <Card className="shadow-lg">
                <CardHeader>
                    <CardTitle className="flex items-center gap-3 text-xl font-headline">
                        <FlaskConical className="w-7 h-7 text-primary" />
                        Today's Lab Tests
                    </CardTitle>
                    <CardDescription>
                        Manage all lab test requests for today. Mark as done or cancel.
                        <Badge className="ml-3">Total Requests Today: {labRequests.length}</Badge>
                    </CardDescription>
                </CardHeader>
            </Card>

            <Card>
                <CardContent className="p-0">
                     {labRequests.length === 0 ? (
                         <div className="p-12 text-center text-muted-foreground">
                            No lab requests for today yet.
                        </div>
                    ) : (
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead>UMR No.</TableHead>
                                    <TableHead>Patient Name</TableHead>
                                    <TableHead>Contact No.</TableHead>
                                    <TableHead>Requesting Doctor</TableHead>
                                    <TableHead>Time</TableHead>
                                    <TableHead>Status</TableHead>
                                    <TableHead className="text-right">Actions</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {labRequests.map(patient => (
                                    <TableRow key={patient.id}>
                                        <TableCell className="font-medium">{patient.umrno}</TableCell>
                                        <TableCell>{patient.patientName}</TableCell>
                                        <TableCell>{patient.contactNumber}</TableCell>
                                        <TableCell>Dr. {patient.doctorName}</TableCell>
                                        <TableCell>{format(patient.registeredAt as Date, 'p')}</TableCell>
                                        <TableCell>
                                            <Badge variant={
                                              patient.labTests?.status === 'REQUESTED' ? 'destructive' : 
                                              patient.labTests?.status === 'COMPLETED' ? 'default' : 'secondary'
                                            }>
                                              {patient.labTests?.status}
                                            </Badge>
                                        </TableCell>
                                        <TableCell className="text-right">
                                            <div className="flex justify-end gap-2">
                                                <AlertDialog>
                                                    <AlertDialogTrigger asChild>
                                                        <Button variant="outline" size="sm" disabled={patient.labTests?.status !== 'REQUESTED'}><XCircle className="mr-2 h-4 w-4" /> Cancel</Button>
                                                    </AlertDialogTrigger>
                                                    <AlertDialogContent>
                                                        <AlertDialogHeader>
                                                            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                                                            <AlertDialogDescription>This will cancel the lab request for {patient.patientName}. This action cannot be undone.</AlertDialogDescription>
                                                        </AlertDialogHeader>
                                                        <AlertDialogFooter>
                                                            <AlertDialogCancel>Back</AlertDialogCancel>
                                                            <AlertDialogAction onClick={() => handleUpdateRequest(patient.id, 'CANCELLED')}>Confirm Cancel</AlertDialogAction>
                                                        </AlertDialogFooter>
                                                    </AlertDialogContent>
                                                </AlertDialog>
                                                <AlertDialog>
                                                    <AlertDialogTrigger asChild>
                                                        <Button size="sm" disabled={patient.labTests?.status !== 'REQUESTED'}><CheckCircle className="mr-2 h-4 w-4" /> Mark as Done</Button>
                                                    </AlertDialogTrigger>
                                                    <AlertDialogContent>
                                                        <AlertDialogHeader>
                                                            <AlertDialogTitle>Confirm Completion</AlertDialogTitle>
                                                            <AlertDialogDescription>
                                                                This will mark the test as completed and send the patient back to Dr. {patient.doctorName} for review.
                                                            </AlertDialogDescription>
                                                        </AlertDialogHeader>
                                                        <AlertDialogFooter>
                                                            <AlertDialogCancel>Back</AlertDialogCancel>
                                                            <AlertDialogAction onClick={() => handleUpdateRequest(patient.id, 'COMPLETED')}>Confirm Done</AlertDialogAction>
                                                        </AlertDialogFooter>
                                                    </AlertDialogContent>
                                                </AlertDialog>
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                ))}
                            </TableBody>
                        </Table>
                    )}
                </CardContent>
            </Card>
        </div>
    );
}

    

    
