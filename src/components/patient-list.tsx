"use client";

import type { Patient } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { User, Phone, Building, Stethoscope, MessageSquare, Tag, FileText, Calendar, Clock } from 'lucide-react';
import { format, formatDistanceToNow } from 'date-fns';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from './ui/tooltip';

interface PatientListProps {
  patients: Patient[];
}

const categoryVariantMap: { [key: string]: 'destructive' | 'default' | 'secondary' } = {
  Urgent: 'destructive',
  Routine: 'default',
  Informational: 'secondary',
};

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
            <p>No patients have been registered yet.</p>
            <p className="text-xs mt-2">Use the form above to add the first patient.</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <TooltipProvider>
      <div className="space-y-6">
        {patients.map((patient) => (
          <Card key={patient.id} className="shadow-lg transition-shadow hover:shadow-xl">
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
              {patient.reviewCategory && (
                <Tooltip>
                    <TooltipTrigger asChild>
                         <Badge variant={categoryVariantMap[patient.reviewCategory] || 'default'} className="capitalize">
                            {patient.reviewCategory}
                        </Badge>
                    </TooltipTrigger>
                    <TooltipContent>
                        <p>{patient.reviewReason}</p>
                    </TooltipContent>
                </Tooltip>
              )}
            </CardHeader>
            <CardContent>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-4 mb-4">
                <InfoItem icon={Phone} label="Contact" value={patient.contactNumber} />
                <InfoItem icon={Building} label="Department" value={patient.department} />
                <InfoItem icon={Stethoscope} label="Doctor" value={patient.doctorName} />
                <InfoItem icon={Tag} label="Status" value={patient.reviewStatus} />
              </div>
              <div className="mt-4 pt-4 border-t">
                 <div className="flex items-start text-sm">
                    <MessageSquare className="w-4 h-4 mt-0.5 mr-3 text-muted-foreground flex-shrink-0" />
                    <div>
                        <span className="font-semibold text-foreground">Review:</span>{' '}
                        <p className="text-muted-foreground whitespace-pre-wrap">{patient.review}</p>
                    </div>
                </div>
              </div>

               <div className="flex items-center justify-end text-xs text-muted-foreground mt-4 space-x-4">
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
