
"use client";

import { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Stethoscope, Clock, Loader2, CalendarOff, CheckCircle2 } from "lucide-react";
import type { Patient } from '@/lib/types';
import { format, isToday } from 'date-fns';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';

const PATIENTS_STORAGE_KEY = 'medi-register-patients';

export default function DoctorPage() {
  const [allPatients, setAllPatients] = useState<Patient[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const { toast } = useToast();

  const loadPatients = useCallback(() => {
    try {
      const storedPatients = localStorage.getItem(PATIENTS_STORAGE_KEY);
      if (storedPatients) {
        const parsedPatients: Patient[] = JSON.parse(storedPatients);
        setAllPatients(parsedPatients);
      }
    } catch (error) {
      console.error("Failed to load patient data:", error);
      toast({
        variant: 'destructive',
        title: 'Error',
        description: 'Failed to load patient data from local storage.',
      });
    } finally {
      setIsLoading(false);
    }
  }, [toast]);
  
  useEffect(() => {
    loadPatients();
  }, [loadPatients]);

  const savePatients = useCallback((updatedPatients: Patient[]) => {
    try {
      localStorage.setItem(PATIENTS_STORAGE_KEY, JSON.stringify(updatedPatients));
      setAllPatients(updatedPatients);
    } catch (error) {
      console.error("Failed to save patient data:", error);
      toast({
        variant: 'destructive',
        title: 'Error',
        description: 'Failed to save updated patient data.',
      });
    }
  }, [toast]);

  const handleMarkAsCompleted = (patientId: string) => {
    const updatedPatients = allPatients.map(p => {
        if (p.id === patientId) {
            return { ...p, status: 'COMPLETED' as const };
        }
        return p;
    });
    savePatients(updatedPatients);
    toast({
        title: 'Success',
        description: 'Appointment marked as completed.',
    });
  };

  const todaysPatients = allPatients
    .filter(p => isToday(new Date(p.registeredAt)))
    .sort((a, b) => new Date(a.registeredAt).getTime() - new Date(b.registeredAt).getTime());

  const newAppointments = todaysPatients.filter(p => p.appointmentType === 'NEW');
  const reviewAppointments = todaysPatients.filter(p => p.appointmentType === 'REVIEW');

  const newAppointmentsCount = newAppointments.length;
  const reviewAppointmentsCount = reviewAppointments.length;
  
  const newCompletedCount = newAppointments.filter(p => p.status === 'COMPLETED').length;
  const reviewCompletedCount = reviewAppointments.filter(p => p.status === 'COMPLETED').length;


  return (
    <div className="space-y-8">
       <Card className="shadow-lg">
        <CardHeader>
            <div className="flex flex-col sm:flex-row justify-between items-start gap-4">
                <div>
                    <CardTitle className="flex items-center gap-3 text-2xl font-headline">
                        <Stethoscope className="w-8 h-8 text-primary" />
                        Today's Appointments
                    </CardTitle>
                    <CardDescription>A list of your patients scheduled for today, {format(new Date(), 'MMMM dd, yyyy')}.</CardDescription>
                </div>
                <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-center bg-secondary p-3 rounded-lg w-full sm:w-auto">
                    <div className="border-r pr-4">
                        <p className="text-sm font-medium text-muted-foreground">New</p>
                        <p className="text-2xl font-bold text-accent">{newAppointmentsCount}</p>
                    </div>
                     <div>
                        <p className="text-sm font-medium text-muted-foreground">Review</p>
                        <p className="text-2xl font-bold">{reviewAppointmentsCount}</p>
                    </div>
                     <div className="border-r pr-4">
                        <p className="text-sm font-medium text-muted-foreground">New Done</p>
                        <p className="text-lg font-bold text-primary">{newCompletedCount} / {newAppointmentsCount}</p>
                    </div>
                     <div>
                        <p className="text-sm font-medium text-muted-foreground">Review Done</p>
                        <p className="text-lg font-bold text-primary">{reviewCompletedCount} / {reviewAppointmentsCount}</p>
                    </div>
                </div>
            </div>
        </CardHeader>
        <CardContent>
            {isLoading ? (
                <div className="flex flex-col items-center justify-center gap-4 py-16 text-muted-foreground">
                    <Loader2 className="w-10 h-10 animate-spin text-primary" />
                    <p>Loading today's appointments...</p>
                </div>
            ) : todaysPatients.length > 0 ? (
                <div className="border rounded-md">
                    <Table>
                        <TableHeader>
                        <TableRow>
                            <TableHead className="w-[120px]">Time</TableHead>
                            <TableHead>UMR No.</TableHead>
                            <TableHead>Patient Name</TableHead>
                            <TableHead>Appointment Type</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead className="text-center">Action</TableHead>
                        </TableRow>
                        </TableHeader>
                        <TableBody>
                        {todaysPatients.map((patient) => (
                            <TableRow key={patient.id} className={patient.status === 'COMPLETED' ? 'bg-secondary/50' : ''}>
                                <TableCell className="font-medium flex items-center gap-2">
                                    <Clock className="w-4 h-4 text-muted-foreground" />
                                    {format(new Date(patient.registeredAt), 'p')}
                                </TableCell>
                                <TableCell>{patient.umrno}</TableCell>
                                <TableCell>{patient.patientName}</TableCell>
                                <TableCell>
                                    <Badge variant={patient.appointmentType === 'NEW' ? 'default' : 'secondary'}>
                                        {patient.appointmentType}
                                    </Badge>
                                </TableCell>
                                <TableCell>
                                    <Badge variant={patient.status === 'COMPLETED' ? 'outline' : 'destructive'}>
                                        {patient.status}
                                    </Badge>
                                </TableCell>
                                <TableCell className="text-center">
                                    {patient.status === 'PENDING' ? (
                                        <Button size="sm" onClick={() => handleMarkAsCompleted(patient.id)}>
                                            <CheckCircle2 className="mr-2 h-4 w-4" />
                                            Complete
                                        </Button>
                                    ) : (
                                        <span className="text-sm text-primary font-semibold">Completed</span>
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
                    <p className="max-w-sm">There are no patients scheduled for today. Check the Front Office page to register new patients.</p>
                </div>
            )}
        </CardContent>
      </Card>
    </div>
  );
}
