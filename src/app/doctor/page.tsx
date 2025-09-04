
"use client";

import { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Stethoscope, Clock, Loader2, CalendarOff, CheckCircle2, UserPlus, UserCheck } from "lucide-react";
import type { Patient } from '@/lib/types';
import { format, startOfDay, endOfDay } from 'date-fns';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { db } from '@/lib/firebase';
import { collection, query, where, onSnapshot, doc, updateDoc, Timestamp, orderBy } from 'firebase/firestore';


export default function DoctorPage() {
  const [todaysPatients, setTodaysPatients] = useState<Patient[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [currentDate, setCurrentDate] = useState('');
  const { toast } = useToast();

  useEffect(() => {
    // Set date on client-side to avoid hydration mismatch
    setCurrentDate(format(new Date(), 'MMMM dd, yyyy'));
  }, []);

  useEffect(() => {
    setIsLoading(true);
    const todayStart = Timestamp.fromDate(startOfDay(new Date()));
    const todayEnd = Timestamp.fromDate(endOfDay(new Date()));

    // This query is simple and should be fast. 
    // It requires a single-field index on 'registeredAt' which Firestore creates automatically.
    const q = query(
        collection(db, "patients"), 
        where("registeredAt", ">=", todayStart),
        where("registeredAt", "<=", todayEnd)
    );

    const unsubscribe = onSnapshot(q, (querySnapshot) => {
        const patientsData = querySnapshot.docs.map(doc => {
            const data = doc.data();
            return {
                id: doc.id,
                ...data,
                registeredAt: (data.registeredAt as Timestamp).toDate().toISOString(),
            } as Patient;
        });
        
        // Sort client-side after fetching
        patientsData.sort((a, b) => new Date(a.registeredAt as string).getTime() - new Date(b.registeredAt as string).getTime());

        setTodaysPatients(patientsData);
        setIsLoading(false);
    }, (error) => {
        console.error("Failed to load patient data:", error);
        toast({
            variant: 'destructive',
            title: 'Error',
            description: 'Failed to load patient data. Check your connection and Firestore rules.',
        });
        setIsLoading(false);
    });

    return () => unsubscribe();
  }, [toast]);


  const handleMarkAsCompleted = async (patientId: string) => {
    const patientRef = doc(db, "patients", patientId);
    try {
        await updateDoc(patientRef, {
            status: 'COMPLETED'
        });
        toast({
            title: 'Success',
            description: 'Appointment marked as completed.',
        });
    } catch (error) {
        console.error("Failed to update patient status:", error);
        toast({
            variant: 'destructive',
            title: 'Error',
            description: 'Failed to update appointment status.',
        });
    }
  };
  
  const newAppointments = todaysPatients.filter(p => p.appointmentType === 'NEW');
  const reviewAppointments = todaysPatients.filter(p => p.appointmentType === 'REVIEW');

  const newAppointmentsCount = newAppointments.length;
  const reviewAppointmentsCount = reviewAppointments.length;
  
  const newCompletedCount = newAppointments.filter(p => p.status === 'COMPLETED').length;
  const reviewCompletedCount = reviewAppointments.filter(p => p.status === 'COMPLETED').length;


  return (
    <div className="space-y-6">
       <Card className="shadow-lg">
        <CardHeader className="p-4">
            <div className="flex flex-col gap-4">
                <div>
                    <CardTitle className="flex items-center gap-3 text-xl font-headline">
                        <Stethoscope className="w-7 h-7 text-primary" />
                        Today's Rota
                    </CardTitle>
                    {currentDate && <CardDescription className="text-xs">{currentDate}</CardDescription>}
                </div>
                 <div className="grid grid-cols-2 gap-3 text-center bg-secondary p-3 rounded-lg">
                    <div className="flex flex-col items-center justify-center gap-1 border-r pr-2">
                        <div className="flex items-center gap-2">
                           <UserPlus className="w-5 h-5 text-accent" />
                           <p className="text-sm font-semibold text-muted-foreground">New</p>
                        </div>
                        <div className="text-xs">
                           <span className="font-bold text-primary">Completed: {newCompletedCount}</span> / <span>Total: {newAppointmentsCount}</span>
                        </div>
                    </div>
                    <div className="flex flex-col items-center justify-center gap-1">
                        <div className="flex items-center gap-2">
                            <UserCheck className="w-5 h-5 text-blue-600" />
                            <p className="text-sm font-semibold text-muted-foreground">Review</p>
                        </div>
                         <div className="text-xs">
                             <span className="font-bold text-primary">Completed: {reviewCompletedCount}</span> / <span>Total: {reviewAppointmentsCount}</span>
                        </div>
                    </div>
                 </div>
            </div>
        </CardHeader>
        <CardContent className="p-0">
            {isLoading ? (
                <div className="flex flex-col items-center justify-center gap-4 py-16 text-muted-foreground">
                    <Loader2 className="w-10 h-10 animate-spin text-primary" />
                    <p>Loading appointments...</p>
                </div>
            ) : todaysPatients.length > 0 ? (
                <div className="border-t">
                    <Table>
                        <TableHeader>
                        <TableRow>
                            <TableHead className="w-[100px] text-xs">Time</TableHead>
                            <TableHead className="text-xs">Patient</TableHead>
                            <TableHead className="text-xs">Type</TableHead>
                            <TableHead className="text-center text-xs">Action</TableHead>
                        </TableRow>
                        </TableHeader>
                        <TableBody>
                        {todaysPatients.map((patient) => (
                            <TableRow key={patient.id} className={patient.status === 'COMPLETED' ? 'bg-secondary/50' : ''}>
                                <TableCell className="text-xs font-medium flex items-center gap-1 py-3 px-2">
                                    <Clock className="w-3 h-3 text-muted-foreground" />
                                    {format(new Date(patient.registeredAt as string), 'p')}
                                </TableCell>
                                <TableCell className="text-xs py-3 px-2">
                                    <p className="font-semibold">{patient.patientName}</p>
                                    <p className="text-muted-foreground">{patient.umrno}</p>
                                </TableCell>
                                <TableCell className="text-xs py-3 px-2">
                                    <Badge variant={patient.appointmentType === 'NEW' ? 'default' : 'secondary'}>
                                        {patient.appointmentType}
                                    </Badge>
                                </TableCell>
                                <TableCell className="text-center py-3 px-2">
                                    {patient.status === 'PENDING' ? (
                                        <Button size="sm" className="h-8 text-xs" onClick={() => handleMarkAsCompleted(patient.id)}>
                                            <CheckCircle2 className="mr-1.5 h-3 w-3" />
                                            Done
                                        </Button>
                                    ) : (
                                        <div className="flex items-center justify-center text-xs text-primary font-semibold">
                                            <CheckCircle2 className="mr-1.5 h-4 w-4" />
                                            <span>Completed</span>
                                        </div>
                                    )}
                                </TableCell>
                            </TableRow>
                        ))}
                        </TableBody>
                    </Table>
                </div>
            ) : (
                <div className="flex flex-col items-center justify-center gap-4 py-16 text-center text-muted-foreground bg-card rounded-lg">
                    <CalendarOff className="w-12 h-12" />
                    <h3 className="text-xl font-semibold">No Appointments Today</h3>
                    <p className="max-w-xs text-sm">There are no patients scheduled for today.</p>
                </div>
            )}
        </CardContent>
      </Card>
    </div>
  );
}
