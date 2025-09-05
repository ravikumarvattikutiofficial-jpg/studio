
"use client";

import { useState, useEffect, useCallback } from 'react';
import { db } from '@/lib/firebase';
import { collection, query, where, getDocs, doc, updateDoc, writeBatch } from 'firebase/firestore';
import type { Patient } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { Loader2, Atom, CheckCircle, XCircle, User, Stethoscope } from 'lucide-react';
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

export default function RadiologyPage() {
    const [radiologyRequests, setRadiologyRequests] = useState<Patient[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const { toast } = useToast();

    const fetchRadiologyRequests = useCallback(async () => {
        setIsLoading(true);
        try {
            const q = query(
                collection(db, "patients"),
                where("radiology.status", "==", "REQUESTED")
            );
            const querySnapshot = await getDocs(q);
            const requests = querySnapshot.docs
                .map(doc => ({ id: doc.id, ...doc.data() } as Patient))
                .sort((a,b) => (a.registeredAt as any) - (b.registeredAt as any));
            setRadiologyRequests(requests);
        } catch (error) {
            console.error("Error fetching radiology requests:", error);
            toast({ variant: 'destructive', title: 'Error', description: 'Failed to fetch radiology requests.' });
        } finally {
            setIsLoading(false);
        }
    }, [toast]);

    useEffect(() => {
        fetchRadiologyRequests();
    }, [fetchRadiologyRequests]);

    const handleUpdateRequest = async (patientId: string, newStatus: 'COMPLETED' | 'CANCELLED') => {
        const patientRef = doc(db, 'patients', patientId);
        try {
            const updates: any = {
                'radiology.status': newStatus
            };
            if (newStatus === 'COMPLETED') {
                updates.status = 'PENDING';
            }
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
                <p>Loading pending radiology requests...</p>
            </div>
        );
    }
    
    return (
        <div className="space-y-6">
            <Card className="shadow-lg">
                <CardHeader>
                    <CardTitle className="flex items-center gap-3 text-xl font-headline">
                        <Atom className="w-7 h-7 text-primary" />
                        Pending Radiology Tests
                    </CardTitle>
                    <CardDescription>
                        Manage incoming radiology test requests from doctors. Mark as done or cancel.
                        <Badge className="ml-3">Total Pending: {radiologyRequests.length}</Badge>
                    </CardDescription>
                </CardHeader>
            </Card>

            {radiologyRequests.length === 0 ? (
                <Card>
                    <CardContent className="p-12 text-center text-muted-foreground">
                        No pending radiology requests.
                    </CardContent>
                </Card>
            ) : (
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                    {radiologyRequests.map(patient => (
                        <Card key={patient.id} className="shadow-md">
                            <CardHeader>
                                <CardTitle className="flex items-center justify-between text-lg">
                                    <div className="flex items-center gap-2">
                                        <User className="w-5 h-5 text-muted-foreground" />
                                        <span>{patient.patientName}</span>
                                    </div>
                                    <Badge variant="outline">{patient.umrno}</Badge>
                                </CardTitle>
                                <CardDescription className="flex items-center gap-2 pt-2">
                                    <Stethoscope className="w-4 h-4" /> Ordered by Dr. {patient.doctorName}
                                </CardDescription>
                            </CardHeader>
                            <CardContent className="flex justify-end gap-2">
                                <AlertDialog>
                                    <AlertDialogTrigger asChild>
                                        <Button variant="outline" size="sm"><XCircle className="mr-2" /> Cancel</Button>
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
                                        <Button size="sm"><CheckCircle className="mr-2" /> Mark as Done</Button>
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
                            </CardContent>
                        </Card>
                    ))}
                </div>
            )}
        </div>
    );
}
