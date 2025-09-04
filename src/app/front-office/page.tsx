
"use client";

import { useState, useEffect, useCallback } from 'react';
import { Loader2, Search, XCircle } from 'lucide-react';
import { collection, query, where, Timestamp, getDocs } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { PatientForm } from '@/components/patient-form';
import { PatientList } from '@/components/patient-list';
import type { Patient } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DateRangePicker } from '@/components/date-range-picker';
import type { DateRange } from 'react-day-picker';
import { startOfDay, endOfDay } from 'date-fns';
import { useToast } from '@/hooks/use-toast';


const getTodaysDateRange = (): DateRange => {
    const todayStart = startOfDay(new Date());
    const todayEnd = endOfDay(new Date());
    return { from: todayStart, to: todayEnd };
};

export default function FrontOfficePage() {
  const [patients, setPatients] = useState<Patient[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [filteredPatients, setFilteredPatients] = useState<Patient[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [dateRange, setDateRange] = useState<DateRange | undefined>(undefined);
  const [appliedDateRange, setAppliedDateRange] = useState<DateRange | undefined>(undefined);
  const { toast } = useToast();

  useEffect(() => {
    const todaysRange = getTodaysDateRange();
    setDateRange(todaysRange);
    setAppliedDateRange(todaysRange);
  }, []);

  const fetchPatients = useCallback(async (range?: DateRange) => {
    if (!range?.from) {
        setPatients([]);
        setIsLoading(false);
        return;
    }
    
    setIsLoading(true);
    
    const startDate = Timestamp.fromDate(startOfDay(range.from));
    const endDate = Timestamp.fromDate(endOfDay(range.to ?? range.from));

    const q = query(
      collection(db, "patients"),
      where("registeredAt", ">=", startDate),
      where("registeredAt", "<=", endDate)
    );

    try {
        const querySnapshot = await getDocs(q);
        const patientsData = querySnapshot.docs.map(doc => {
            const data = doc.data();
            return {
                id: doc.id,
                ...data,
                registeredAt: (data.registeredAt as Timestamp).toDate().toISOString(),
            } as Patient;
        });
        
        // Manually sort by date descending
        patientsData.sort((a, b) => new Date(b.registeredAt as string).getTime() - new Date(a.registeredAt as string).getTime());

        setPatients(patientsData);
    } catch (error) {
        console.error("Error fetching patients:", error);
        toast({
            variant: "destructive",
            title: "Query Error",
            description: "Could not fetch patient data. You may need to create a Firestore index. Check the browser console for a link to create it.",
        });
    } finally {
        setIsLoading(false);
    }
  }, [toast]);


  useEffect(() => {
    if (appliedDateRange) {
      fetchPatients(appliedDateRange);
    }
  }, [appliedDateRange, fetchPatients]);


  useEffect(() => {
    let newFilteredPatients = patients;

    if (searchTerm) {
      const lowercasedFilter = searchTerm.toLowerCase();
      newFilteredPatients = newFilteredPatients.filter(p =>
        p.patientName.toLowerCase().includes(lowercasedFilter) ||
        p.umrno.toLowerCase().includes(lowercasedFilter) ||
        (p.contactNumber && p.contactNumber.toLowerCase().includes(lowercasedFilter)) ||
        p.department.toLowerCase().includes(lowercasedFilter) ||
        p.doctorName.toLowerCase().includes(lowercasedFilter)
      );
    }
    
    setFilteredPatients(newFilteredPatients);
  }, [searchTerm, patients]);


  const handleDateSearch = () => {
    setAppliedDateRange(dateRange);
  };
  
  const handleClearFilters = () => {
    setSearchTerm('');
    const todaysRange = getTodaysDateRange();
    setDateRange(todaysRange);
    setAppliedDateRange(todaysRange);
  };

  return (
    <div className="flex flex-col space-y-8">
      <PatientForm 
        onRegistrationSuccess={() => fetchPatients(appliedDateRange)} 
        patients={patients}
      />
      <div id="patient-list">
        <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-center font-headline text-foreground mb-4 sm:mb-6">
          Registered Patients / Appointments
        </h2>
        <div className="max-w-4xl mx-auto p-4 mb-4 sm:mb-6 bg-card rounded-lg shadow-md">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
                <div className="relative">
                    <label htmlFor='search-input' className='sr-only'>Search by Name, UMR, Phone...</label>
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
                    <Input
                        id='search-input'
                        placeholder="Search by Name, UMR, Phone..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="pl-10"
                    />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_auto] gap-2">
                    <DateRangePicker date={dateRange} onDateChange={setDateRange} />
                     <Button onClick={handleDateSearch} disabled={!dateRange?.from}>
                        <Search className="h-4 w-4 mr-2" />
                        Search
                    </Button>
                    <Button variant="outline" onClick={handleClearFilters}>
                        <XCircle className="h-4 w-4 mr-2" />
                        Clear
                    </Button>
                </div>
            </div>
        </div>

        {isLoading ? (
          <div className="flex justify-center items-center py-10">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        ) : (
          <PatientList patients={filteredPatients} />
        )}
      </div>
    </div>
  );
}
