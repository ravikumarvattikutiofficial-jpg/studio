"use client";

import type { Patient } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { User, Phone, Building, Stethoscope, FileText, Calendar, Clock, Contact } from 'lucide-react';
import { format, formatDistanceToNow } from 'date-fns';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from './ui/tooltip';
import { Badge } from './ui/badge';

interface PatientListProps {
  patients: Patient[];
}

function InfoItem({ icon: Icon, label, value }: { icon: React.ElementType, label: string, value?: string }) {
  if (!value) return null;
  return (
    <div className="flex items-start text-sm">
      <Icon className="w-4 h-4 mt-0.5 mr-3 text-muted-foreground flex-shrink-0" />
      <div>
        <span className="font-semibold text-foreground">{label}:</span>{' '}
        <span className="text-muted-foreground">{value}</span>
      </div>
    </div>
  );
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

  return (
    <TooltipProvider>
      <div className="space-y-6">
        {patients.map((patient) => (
          <Card key={patient.id} className="shadow-lg transition-shadow hover:shadow-xl max-w-4xl mx-auto">
            <CardHeader className="flex flex-row items-start justify-between space-y-0 pb-2">
              <div>
                <CardTitle className="text-xl font-headline flex items-center">
                  <User className="w-5 h-5 mr-2 text-primary"/>
                  {patient.patientName}
                </CardTitle>
                <CardDescription className="flex items-center pt-1">
                    <FileText className="w-3.5 h-3.5 mr-1.5"/>
                    {patient.umrno}
                </CardDescription>
              </div>
              <Badge variant={patient.appointmentType === 'NEW' ? 'default' : 'secondary'}>
                {patient.appointmentType}
              </Badge>
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4 mb-4">
                <InfoItem icon={Phone} label="Contact" value={patient.contactNumber} />
                <InfoItem icon={Building} label="Department" value={patient.department} />
                <InfoItem icon={Stethoscope} label="Doctor" value={patient.doctorName} />
              </div>

               <div className="flex items-center justify-end text-xs text-muted-foreground mt-4 space-x-4 pt-4 border-t">
                <div className="flex items-center">
                    <Calendar className="w-3.5 h-3.5 mr-1.5"/>
                    <span>{format(new Date(patient.registeredAt), 'PPP')}</span>
                </div>
                 <div className="flex items-center">
                    <Clock className="w-3.5 h-3.5 mr-1.5"/>
                    <Tooltip>
                        <TooltipTrigger asChild>
                            <span>{formatDistanceToNow(new Date(patient.registeredAt), { addSuffix: true })}</span>
                        </TooltipTrigger>
                         <TooltipContent>
                            <p>{format(new Date(patient.registeredAt), 'pp')}</p>
                        </TooltipContent>
                    </Tooltip>
                </div>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </TooltipProvider>
  );
}
