
"use client";

import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Stethoscope, User, Clock, Loader2, CalendarOff } from "lucide-react";
import type { Patient } from '@/lib/types';
import { format, isToday } from 'date-fns';

const PATIENTS_STORAGE_KEY = 'medi-register-patients';

export default function DoctorPage() {
  const [todaysPatients, setTodaysPatients] = useState<Patient[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    try {
      const storedPatients = localStorage.getItem(PATIENTS_STORAGE_KEY);
      if (storedPatients) {
        const allPatients: Patient[] = JSON.parse(storedPatients);
        const filtered = allPatients.filter(p => isToday(new Date(p.registeredAt)));
        // Sort by registration time, earliest first
        filtered.sort((a, b) => new Date(a.registeredAt).getTime() - new Date(b.registeredAt).getTime());
        setTodaysPatients(filtered);
      }
    } catch (error) {
      console.error("Failed to load patient data:", error);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const newAppointmentsCount = todaysPatients.filter(p => p.appointmentType === 'NEW').length;
  const reviewAppointmentsCount = todaysPatients.filter(p => p.appointmentType === 'REVIEW').length;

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
                <div className="text-left sm:text-right flex-shrink-0 bg-secondary p-3 rounded-lg">
                     <p className="text-sm font-medium text-muted-foreground">Total Appointments</p>
                     <p className="text-lg font-bold">
                        <span className="text-primary">{newAppointmentsCount}</span> New | <span className="text-accent">{reviewAppointmentsCount}</span> Review
                    </p>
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
                            <TableHead>Consulting Doctor</TableHead>
                        </TableRow>
                        </TableHeader>
                        <TableBody>
                        {todaysPatients.map((patient) => (
                            <TableRow key={patient.id}>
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
                                <TableCell>{patient.doctorName}</TableCell>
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
