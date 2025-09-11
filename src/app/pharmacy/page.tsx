
"use client";

import { useState, useEffect, useCallback } from 'react';
import { db } from '@/lib/firebase';
import { collection, query, where, getDocs, doc, updateDoc, Timestamp } from 'firebase/firestore';
import type { Patient } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { Loader2, Pill, CheckCircle } from 'lucide-react';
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

export default function PharmacyPage() {
    const [pharmacyRequests, setPharmacyRequests] = useState<Patient[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const { toast } = useToast();

    const fetchPharmacyRequests = useCallback(async () => {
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
             const statusOrder = { 'PENDING': 0, 'COMPLETED': 1 };
            const requests = querySnapshot.docs
                .map(doc => {
                    const data = doc.data();
                    return { 
                        id: doc.id, 
                        ...data,
                        registeredAt: (data.registeredAt as Timestamp).toDate()
                    } as Patient;
                })
                .filter(patient => patient.pharmacy) // Filter for any pharmacy request
                .sort((a,b) => {
                    const statusA = statusOrder[a.pharmacy?.status!] ?? 2;
                    const statusB = statusOrder[b.pharmacy?.status!] ?? 2;
                    if(statusA !== statusB) {
                        return statusA - statusB;
                    }
                    return (a.registeredAt as Date).getTime() - (b.registeredAt as Date).getTime();
                });
            
            setPharmacyRequests(requests);
        } catch (error) {
            console.error("Error fetching pharmacy requests:", error);
            toast({ variant: 'destructive', title: 'Error', description: 'Failed to fetch pharmacy requests. You may need to create a Firestore index.' });
        } finally {
            setIsLoading(false);
        }
    }, [toast]);

    useEffect(() => {
        fetchPharmacyRequests();
    }, [fetchPharmacyRequests]);

    const handleUpdateRequest = async (patientId: string) => {
        const patientRef = doc(db, 'patients', patientId);
        try {
            await updateDoc(patientRef, {
                'pharmacy.status': 'COMPLETED',
            });

            toast({
                title: 'Success',
                description: `Request marked as completed.`,
            });
            fetchPharmacyRequests();
        } catch (error) {
            console.error(`Error updating pharmacy request:`, error);
            toast({ variant: 'destructive', title: 'Error', description: 'Failed to update pharmacy request.' });
        }
    };
    
    if (isLoading) {
        return (
            <div className="flex flex-col items-center justify-center gap-4 py-16 text-muted-foreground">
                <Loader2 className="w-10 h-10 animate-spin text-primary" />
                <p>Loading today's pharmacy requests...</p>
            </div>
        );
    }
    
    const pendingCount = pharmacyRequests.filter(p => p.pharmacy?.status === 'PENDING').length;

    return (
        <div className="space-y-6">
            <Card className="shadow-lg">
                <CardHeader>
                    <CardTitle className="flex items-center gap-3 text-xl font-headline">
                        <Pill className="w-7 h-7 text-primary" />
                        Today's Pharmacy Requests
                    </CardTitle>
                    <CardDescription>
                        Manage all medication requests for today. Mark as completed after dispensing.
                        <Badge className="ml-3">Pending Requests: {pendingCount}</Badge>
                    </CardDescription>
                </CardHeader>
            </Card>

            <Card>
                <CardContent className="p-0">
                     {pharmacyRequests.length === 0 ? (
                         <div className="p-12 text-center text-muted-foreground">
                            No pharmacy requests for today.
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
                                {pharmacyRequests.map(patient => (
                                    <TableRow key={patient.id}>
                                        <TableCell className="font-medium">{patient.umrno}</TableCell>
                                        <TableCell>{patient.patientName}</TableCell>
                                        <TableCell>{patient.contactNumber}</TableCell>
                                        <TableCell>Dr. {patient.doctorName}</TableCell>
                                        <TableCell>{format(patient.registeredAt as Date, 'p')}</TableCell>
                                        <TableCell>
                                            <Badge variant={patient.pharmacy?.status === 'PENDING' ? 'destructive' : 'default'}>
                                              {patient.pharmacy?.status}
                                            </Badge>
                                        </TableCell>
                                        <TableCell className="text-right">
                                            <div className="flex justify-end gap-2">
                                                <AlertDialog>
                                                    <AlertDialogTrigger asChild>
                                                        <Button size="sm" disabled={patient.pharmacy?.status !== 'PENDING'}>
                                                            <CheckCircle className="mr-2 h-4 w-4" /> Mark as Completed
                                                        </Button>
                                                    </AlertDialogTrigger>
                                                    <AlertDialogContent>
                                                        <AlertDialogHeader>
                                                            <AlertDialogTitle>Confirm Completion</AlertDialogTitle>
                                                            <AlertDialogDescription>
                                                                This will mark the medication for {patient.patientName} as dispensed.
                                                            </AlertDialogDescription>
                                                        </AlertDialogHeader>
                                                        <AlertDialogFooter>
                                                            <AlertDialogCancel>Back</AlertDialogCancel>
                                                            <AlertDialogAction onClick={() => handleUpdateRequest(patient.id)}>Confirm</AlertDialogAction>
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

    

    
