
"use client";

import { useState, useEffect, useCallback } from 'react';
import { db } from '@/lib/firebase';
import { collection, query, where, getDocs, Timestamp } from 'firebase/firestore';
import type { Patient } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { Loader2, Users, Calendar, PieChart, ClipboardCheck, UserCheck, UserPlus } from 'lucide-react';
import { startOfDay, endOfDay } from 'date-fns';
import { DateRangePicker } from '@/components/date-range-picker';
import { DateRange } from 'react-day-picker';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';

const getTodaysDateRange = (): DateRange => {
    const todayStart = startOfDay(new Date());
    const todayEnd = endOfDay(new Date());
    return { from: todayStart, to: todayEnd };
};

interface ReportData {
    totalPatients: number;
    newPatients: number;
    reviewPatients: number;
    departmentCounts: { name: string; count: number }[];
    doctorCounts: { name: string; count: number }[];
    medicalAdmissions: number;
    surgicalAdmissions: number;
}

export default function ReportsPage() {
    const [reportData, setReportData] = useState<ReportData | null>(null);
    const [isLoading, setIsLoading] = useState(true);
    const [dateRange, setDateRange] = useState<DateRange | undefined>(getTodaysDateRange());
    const { toast } = useToast();

    const fetchReportData = useCallback(async (range?: DateRange) => {
        if (!range?.from) {
            setReportData(null);
            setIsLoading(false);
            return;
        }

        setIsLoading(true);
        try {
            const startDate = Timestamp.fromDate(startOfDay(range.from));
            const endDate = Timestamp.fromDate(endOfDay(range.to ?? range.from));

            const q = query(
                collection(db, "patients"),
                where("registeredAt", ">=", startDate),
                where("registeredAt", "<=", endDate)
            );
            const querySnapshot = await getDocs(q);
            const patients = querySnapshot.docs.map(doc => {
                 const data = doc.data();
                 return {
                    ...data,
                    registeredAt: (data.registeredAt as Timestamp).toDate().toISOString()
                 } as Patient
            });

            const departmentCounts: Record<string, number> = {};
            const doctorCounts: Record<string, number> = {};
            let newPatients = 0;
            let reviewPatients = 0;
            let medicalAdmissions = 0;
            let surgicalAdmissions = 0;

            patients.forEach(p => {
                // Department counts
                departmentCounts[p.department] = (departmentCounts[p.department] || 0) + 1;

                // Doctor counts
                doctorCounts[p.doctorName] = (doctorCounts[p.doctorName] || 0) + 1;

                // Appointment types
                if (p.appointmentType === 'NEW') newPatients++;
                if (p.appointmentType === 'REVIEW') reviewPatients++;

                // Admission counts
                if (p.medicalAdmission?.status && ['REQUESTED', 'ADMITTED'].includes(p.medicalAdmission.status)) {
                    medicalAdmissions++;
                }
                if (p.surgicalAdmission?.status && ['REQUESTED', 'ADMITTED'].includes(p.surgicalAdmission.status)) {
                    surgicalAdmissions++;
                }
            });

            setReportData({
                totalPatients: patients.length,
                newPatients,
                reviewPatients,
                departmentCounts: Object.entries(departmentCounts).map(([name, count]) => ({ name, count })).sort((a,b) => b.count - a.count),
                doctorCounts: Object.entries(doctorCounts).map(([name, count]) => ({ name, count })).sort((a,b) => b.count - a.count),
                medicalAdmissions,
                surgicalAdmissions,
            });

        } catch (error) {
            console.error("Error fetching report data:", error);
            toast({ variant: 'destructive', title: 'Error', description: 'Failed to fetch report data.' });
        } finally {
            setIsLoading(false);
        }
    }, [toast]);

    useEffect(() => {
        fetchReportData(dateRange);
    }, [fetchReportData, dateRange]);

    return (
        <div className="space-y-6">
            <Card className="shadow-lg">
                <CardHeader>
                    <CardTitle className="flex items-center gap-3 text-xl font-headline">
                        <PieChart className="w-7 h-7 text-primary" />
                        Reports Dashboard
                    </CardTitle>
                    <CardDescription>
                        Analytics and insights into patient data. Use the date picker to filter results.
                    </CardDescription>
                </CardHeader>
                <CardContent>
                     <div className="flex flex-wrap items-center gap-2">
                        <DateRangePicker date={dateRange} onDateChange={setDateRange} />
                        <Button variant="outline" onClick={() => fetchReportData(dateRange)} disabled={isLoading}>
                            {isLoading ? <Loader2 className="w-4 h-4 mr-2 animate-spin"/> : <Calendar className="w-4 h-4 mr-2"/>}
                            Generate Report
                        </Button>
                    </div>
                </CardContent>
            </Card>

            {isLoading ? (
                <div className="flex justify-center items-center p-12">
                    <Loader2 className="w-8 h-8 animate-spin text-primary" />
                </div>
            ) : !reportData ? (
                 <div className="p-12 text-center text-muted-foreground">
                    Select a date range and click "Generate Report" to view data.
                </div>
            ) : (
                <Accordion type="single" collapsible className="w-full space-y-4" defaultValue="item-1">
                    <AccordionItem value="item-1">
                        <AccordionTrigger className='text-lg font-semibold px-4 py-3 bg-card rounded-lg'>Main Dashboard</AccordionTrigger>
                        <AccordionContent>
                             <div className="space-y-6 pt-4">
                                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
                                    <Card>
                                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                                            <CardTitle className="text-sm font-medium">Total Patients</CardTitle>
                                            <Users className="h-4 w-4 text-muted-foreground" />
                                        </CardHeader>
                                        <CardContent>
                                            <div className="text-2xl font-bold">{reportData.totalPatients}</div>
                                        </CardContent>
                                    </Card>
                                    <Card>
                                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                                            <CardTitle className="text-sm font-medium">New / Review</CardTitle>
                                            <UserCheck className="h-4 w-4 text-muted-foreground" />
                                        </CardHeader>
                                        <CardContent>
                                            <div className="text-2xl font-bold">{reportData.newPatients} / {reportData.reviewPatients}</div>
                                            <p className="text-xs text-muted-foreground">New vs Review appointments</p>
                                        </CardContent>
                                    </Card>
                                    <Card>
                                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                                            <CardTitle className="text-sm font-medium">Medical Admissions</CardTitle>
                                            <UserPlus className="h-4 w-4 text-muted-foreground" />
                                        </CardHeader>
                                        <CardContent>
                                            <div className="text-2xl font-bold">{reportData.medicalAdmissions}</div>
                                        </CardContent>
                                    </Card>
                                    <Card>
                                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                                            <CardTitle className="text-sm font-medium">Surgical Admissions</CardTitle>
                                            <ClipboardCheck className="h-4 w-4 text-muted-foreground" />
                                        </CardHeader>
                                        <CardContent>
                                            <div className="text-2xl font-bold">{reportData.surgicalAdmissions}</div>
                                        </CardContent>
                                    </Card>
                                </div>

                                <div className="grid gap-6 md:grid-cols-2">
                                    <Card>
                                        <CardHeader>
                                            <CardTitle>Patients by Department</CardTitle>
                                        </CardHeader>
                                        <CardContent>
                                           <div className="max-h-[300px] overflow-y-auto">
                                                <Table>
                                                    <TableHeader>
                                                        <TableRow>
                                                            <TableHead>Department Name</TableHead>
                                                            <TableHead className="text-right">Patient Count</TableHead>
                                                        </TableRow>
                                                    </TableHeader>
                                                    <TableBody>
                                                        {reportData.departmentCounts.map(dept => (
                                                            <TableRow key={dept.name}>
                                                                <TableCell className="font-medium">{dept.name}</TableCell>
                                                                <TableCell className="text-right">{dept.count}</TableCell>
                                                            </TableRow>
                                                        ))}
                                                    </TableBody>
                                                </Table>
                                            </div>
                                        </CardContent>
                                    </Card>
                                    <Card>
                                         <CardHeader>
                                            <CardTitle>Patients by Doctor</CardTitle>
                                        </CardHeader>
                                        <CardContent>
                                            <div className="max-h-[300px] overflow-y-auto">
                                                <Table>
                                                    <TableHeader>
                                                        <TableRow>
                                                            <TableHead>Doctor Name</TableHead>
                                                            <TableHead className="text-right">Patient Count</TableHead>
                                                        </TableRow>
                                                    </TableHeader>
                                                    <TableBody>
                                                        {reportData.doctorCounts.map(doc => (
                                                            <TableRow key={doc.name}>
                                                                <TableCell className="font-medium">Dr. {doc.name}</TableCell>
                                                                <TableCell className="text-right">{doc.count}</TableCell>
                                                            </TableRow>
                                                        ))}
                                                    </TableBody>
                                                </Table>
                                            </div>
                                        </CardContent>
                                    </Card>
                                </div>
                            </div>
                        </AccordionContent>
                    </AccordionItem>
                    
                    <AccordionItem value="item-2">
                         <AccordionTrigger className='text-lg font-semibold px-4 py-3 bg-card rounded-lg'>Custom Report 1</AccordionTrigger>
                         <AccordionContent>
                            <div className="pt-4">
                                <Card>
                                    <CardHeader>
                                        <CardTitle>Custom Report Details</CardTitle>
                                    </CardHeader>
                                    <CardContent>
                                        <p className="text-muted-foreground">This is a placeholder for custom report 1.</p>
                                    </CardContent>
                                </Card>
                             </div>
                         </AccordionContent>
                    </AccordionItem>
                </Accordion>
            )}
        </div>
    );
}

    