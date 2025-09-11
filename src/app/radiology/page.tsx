
"use client";

import { useState, useEffect, useCallback, useMemo } from 'react';
import { db } from '@/lib/firebase';
import { collection, query, where, getDocs, doc, updateDoc, Timestamp, orderBy } from 'firebase/firestore';
import type { Patient } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { Loader2, Atom, CheckCircle, XCircle } from 'lucide-react';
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
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useAuth } from '@/context/auth-context';


const ALL_RADIOLOGY_TESTS = ["CT", "X-RAY", "PET-CT", "MRI", "ULTRASOUND"];

type GroupedRequests = Record<string, Patient[]>;

export default function RadiologyPage() {
    const [radiologyRequests, setRadiologyRequests] = useState<Patient[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const { toast } = useToast();
    const { userProfile } = useAuth();
    
    const visibleRadiologyTests = useMemo(() => {
        if (!userProfile) return [];
        if (userProfile.permissions?.admin?.read) return ALL_RADIOLOGY_TESTS;
        return userProfile.radiologyTestAccess || [];
    }, [userProfile]);

    const fetchRadiologyRequests = useCallback(async () => {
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
                .filter(patient => patient.radiology && patient.radiology.tests.length > 0)
                .sort((a,b) => {
                     const statusA = statusOrder[a.radiology?.plan?.status!] ?? 3;
                    const statusB = statusOrder[b.radiology?.plan?.status!] ?? 3;
                     if (statusA !== statusB) {
                        return statusA - statusB;
                    }
                    return (a.registeredAt as Date).getTime() - (b.registeredAt as Date).getTime();
                });
            
            setRadiologyRequests(requests);
        } catch (error) {
            console.error("Error fetching radiology requests:", error);
            toast({ variant: 'destructive', title: 'Error', description: 'Failed to fetch radiology requests. You might need to create a Firestore index.' });
        } finally {
            setIsLoading(false);
        }
    }, [toast]);

    useEffect(() => {
        fetchRadiologyRequests();
    }, [fetchRadiologyRequests]);
    
    const groupedRequests = useMemo((): GroupedRequests => {
        const groups: GroupedRequests = {};
        visibleRadiologyTests.forEach(test => groups[test] = []);
        
        radiologyRequests.forEach(patient => {
            patient.radiology?.tests.forEach(test => {
                if (groups[test]) {
                    groups[test].push(patient);
                }
            });
        });
        
        return groups;
    }, [radiologyRequests, visibleRadiologyTests]);


    const handleUpdateRequest = async (patientId: string, newStatus: 'COMPLETED' | 'CANCELLED') => {
        const patientRef = doc(db, 'patients', patientId);
        try {
            const updates: any = {
                'radiology.plan.status': newStatus,
            };
            
            await updateDoc(patientRef, updates);

            toast({
                title: 'Success',
                description: `Radiology request has been ${newStatus.toLowerCase()}.`,
            });
            fetchRadiologyRequests();
        } catch (error) {
            console.error(`Error updating radiology request to ${newStatus}:`, error);
            toast({ variant: 'destructive', title: 'Error', description: 'Failed to update radiology request.' });
        }
    };
    
    if (isLoading) {
        return (
            <div className="flex flex-col items-center justify-center gap-4 py-16 text-muted-foreground">
                <Loader2 className="w-10 h-10 animate-spin text-primary" />
                <p>Loading today's radiology requests...</p>
            </div>
        );
    }
    
    const totalVisibleRequests = Object.values(groupedRequests).flat().length;
    
    return (
        <div className="space-y-6">
            <Card className="shadow-lg">
                <CardHeader>
                    <CardTitle className="flex items-center gap-3 text-xl font-headline">
                        <Atom className="w-7 h-7 text-primary" />
                        Today's Radiology Tests
                    </CardTitle>
                    <CardDescription>
                        Manage all radiology test requests for today, grouped by test type.
                        <Badge className="ml-3">Total Patients Today: {totalVisibleRequests}</Badge>
                    </CardDescription>
                </CardHeader>
            </Card>
            
            {totalVisibleRequests === 0 ? (
                 <Card>
                    <CardContent className="p-12 text-center text-muted-foreground">
                        No radiology requests for today matching your permissions.
                    </CardContent>
                </Card>
            ) : (
                <Accordion type="multiple" className="w-full space-y-4">
                     {visibleRadiologyTests.map(test => {
                        const patientsForTest = groupedRequests[test];
                        if(!patientsForTest || patientsForTest.length === 0) return null;
                        const pendingCount = patientsForTest.filter(p => p.radiology?.plan?.status === 'REQUESTED').length;

                        return (
                            <Card key={test}>
                                <AccordionItem value={test} className="border-b-0">
                                    <AccordionTrigger className="p-4 hover:no-underline hover:bg-secondary/50 rounded-t-lg text-lg font-semibold text-primary">
                                       <div className="flex justify-between w-full items-center">
                                            <span>{test}</span>
                                            <Badge variant={pendingCount > 0 ? "destructive" : "default"}>
                                                {pendingCount} Pending / {patientsForTest.length} Total
                                            </Badge>
                                        </div>
                                    </AccordionTrigger>
                                    <AccordionContent className="p-0 border-t">
                                        <Table>
                                            <TableHeader>
                                                <TableRow>
                                                    <TableHead>UMR No.</TableHead>
                                                    <TableHead>Patient Name</TableHead>
                                                    <TableHead>Contact No.</TableHead>
                                                    <TableHead>Requesting Doctor</TableHead>
                                                    <TableHead>Status</TableHead>
                                                    <TableHead className="text-right">Actions</TableHead>
                                                </TableRow>
                                            </TableHeader>
                                            <TableBody>
                                                {patientsForTest.map(patient => (
                                                    <TableRow key={patient.id}>
                                                        <TableCell className="font-medium">{patient.umrno}</TableCell>
                                                        <TableCell>{patient.patientName}</TableCell>
                                                        <TableCell>{patient.contactNumber}</TableCell>
                                                        <TableCell>Dr. {patient.doctorName}</TableCell>
                                                        <TableCell>
                                                            <Badge variant={
                                                                patient.radiology?.plan?.status === 'REQUESTED' ? 'destructive' :
                                                                patient.radiology?.plan?.status === 'COMPLETED' ? 'default' : 'secondary'
                                                            }>
                                                                {patient.radiology?.plan?.status}
                                                            </Badge>
                                                        </TableCell>
                                                        <TableCell className="text-right">
                                                             <div className="flex justify-end gap-2">
                                                                <AlertDialog>
                                                                    <AlertDialogTrigger asChild>
                                                                        <Button variant="outline" size="sm" disabled={patient.radiology?.plan?.status !== 'REQUESTED'}><XCircle className="mr-2 h-4 w-4" /> Cancel</Button>
                                                                    </AlertDialogTrigger>
                                                                    <AlertDialogContent>
                                                                        <AlertDialogHeader>
                                                                            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                                                                            <AlertDialogDescription>This will cancel the radiology request for {patient.patientName}. This action cannot be undone.</AlertDialogDescription>
                                                                        </AlertDialogHeader>
                                                                        <AlertDialogFooter>
                                                                            <AlertDialogCancel>Back</AlertDialogCancel>
                                                                            <AlertDialogAction onClick={() => handleUpdateRequest(patient.id, 'CANCELLED')}>Confirm Cancel</AlertDialogAction>
                                                                        </AlertDialogFooter>
                                                                    </AlertDialogContent>
                                                                </AlertDialog>
                                                                <AlertDialog>
                                                                    <AlertDialogTrigger asChild>
                                                                        <Button size="sm" disabled={patient.radiology?.plan?.status !== 'REQUESTED'}><CheckCircle className="mr-2 h-4 w-4" /> Mark as Done</Button>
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
                                    </AccordionContent>
                                </AccordionItem>
                             </Card>
                        )
                    })}
                </Accordion>
            )}
        </div>
    );
}

    

    
