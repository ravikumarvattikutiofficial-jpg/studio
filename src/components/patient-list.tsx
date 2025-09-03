
"use client";

import type { Patient } from '@/lib/types';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { Card, CardContent } from '@/components/ui/card';
import { format } from 'date-fns';
import { Badge } from './ui/badge';
import { ScrollArea, ScrollBar } from './ui/scroll-area';
import { Timestamp } from 'firebase/firestore';

interface PatientListProps {
  patients: Patient[];
}

export function PatientList({ patients }: PatientListProps) {
  if (patients.length === 0) {
    return (
      <Card className="text-center text-muted-foreground py-10 shadow-sm">
        <CardContent>
            <p>No patients found for the selected criteria.</p>
            <p className="text-xs mt-2">Use the form above to add a new patient or adjust search filters.</p>
        </CardContent>
      </Card>
    );
  }

  const formatDate = (dateValue: string | Timestamp) => {
    if (typeof dateValue === 'string') {
        return format(new Date(dateValue), 'dd/MM/yy p');
    }
    return format(dateValue.toDate(), 'dd/MM/yy p');
  }

  return (
    <Card className="shadow-lg">
        <ScrollArea className="max-h-[500px] w-full">
            <div className="overflow-x-auto">
                <Table className='min-w-[700px]'>
                    <TableHeader>
                        <TableRow>
                            <TableHead className="w-[150px]">UMR No</TableHead>
                            <TableHead>Patient Name</TableHead>
                            <TableHead>Type</TableHead>
                            <TableHead>Doctor</TableHead>
                            <TableHead>Department</TableHead>
                            <TableHead className="text-right">Registered At</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {patients.map((patient) => (
                        <TableRow key={patient.id}>
                            <TableCell className="font-medium">{patient.umrno}</TableCell>
                            <TableCell>{patient.patientName}</TableCell>
                            <TableCell>
                                <Badge variant={patient.appointmentType === 'NEW' ? 'default' : 'secondary'}>
                                    {patient.appointmentType}
                                </Badge>
                            </TableCell>
                            <TableCell>{patient.doctorName}</TableCell>
                            <TableCell>{patient.department}</TableCell>
                            <TableCell className="text-right">{formatDate(patient.registeredAt)}</TableCell>
                        </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </div>
             <ScrollBar orientation="horizontal" />
        </ScrollArea>
    </Card>
  );
}
