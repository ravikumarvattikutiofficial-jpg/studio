"use client";

import { useState, useEffect, useCallback } from 'react';
import { ClipboardPlus, List, Loader2, Search, XCircle } from 'lucide-react';
import { PatientForm } from '@/components/patient-form';
import { PatientList } from '@/components/patient-list';
import type { Patient } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DateRangePicker } from '@/components/date-range-picker';
import type { DateRange } from 'react-day-picker';
import { startOfDay, endOfDay } from 'date-fns';

const PATIENTS_STORAGE_KEY = 'medi-register-patients';

const getTodaysDateRange = (): DateRange => {
    const todayStart = startOfDay(new Date());
    const todayEnd = endOfDay(new Date());
    return { from: todayStart, to: todayEnd };
};

export default function Home() {
  const [patients, setPatients] = useState<Patient[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [filteredPatients, setFilteredPatients] = useState<Patient[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [dateRange, setDateRange] = useState<DateRange | undefined>(undefined);
  const [appliedDateRange, setAppliedDateRange] = useState<DateRange | undefined>(undefined);

  useEffect(() => {
    // Set initial date range on client-side to avoid hydration errors
    const todaysRange = getTodaysDateRange();
    setDateRange(todaysRange);
    setAppliedDateRange(todaysRange);
    
    try {
      const storedPatients = localStorage.getItem(PATIENTS_STORAGE_KEY);
      if (storedPatients) {
        const parsedPatients = JSON.parse(storedPatients);
        setPatients(parsedPatients);
      }
    } catch (error) {
      console.error("Failed to load patients from local storage:", error);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let newFilteredPatients = patients;

    if (searchTerm) {
      const lowercasedFilter = searchTerm.toLowerCase();
      newFilteredPatients = newFilteredPatients.filter(p =>
        p.patientName.toLowerCase().includes(lowercasedFilter) ||
        p.umrno.toLowerCase().includes(lowercasedFilter) ||
        p.contactNumber.toLowerCase().includes(lowercasedFilter) ||
        p.department.toLowerCase().includes(lowercasedFilter) ||
        p.doctorName.toLowerCase().includes(lowercasedFilter)
      );
    }

    if (appliedDateRange?.from) {
        newFilteredPatients = newFilteredPatients.filter(p => {
            const patientDate = new Date(p.registeredAt);
            const toDate = appliedDateRange.to ?? appliedDateRange.from;
            return patientDate >= appliedDateRange.from! && patientDate <= toDate;
        });
    }

    setFilteredPatients(newFilteredPatients);
  }, [searchTerm, appliedDateRange, patients]);

  const handleDateSearch = () => {
    setAppliedDateRange(dateRange);
  };
  
  const handleClearFilters = () => {
    setSearchTerm('');
    const todaysRange = getTodaysDateRange();
    setDateRange(todaysRange);
    setAppliedDateRange(todaysRange);
  };


  const addPatient = useCallback((patient: Patient) => {
    setPatients(prevPatients => {
      const newPatients = [...prevPatients];
      const existingPatientIndex = newPatients.findIndex(p => p.id === patient.id);

      if (existingPatientIndex !== -1) {
        // Update existing patient for a new appointment
        newPatients[existingPatientIndex] = patient;
      } else {
        // Add new patient
        newPatients.unshift(patient);
      }
      
      try {
        localStorage.setItem(PATIENTS_STORAGE_KEY, JSON.stringify(newPatients));
      } catch (error) {
        console.error("Failed to save patients to local storage:", error);
      }
      return newPatients;
    });
  }, []);

  return (
    <div className="flex flex-col min-h-screen bg-background font-body">
      <header className="sticky top-0 z-40 w-full border-b bg-primary text-primary-foreground">
        <div className="container flex items-center justify-between h-16 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center">
            <ClipboardPlus className="w-6 h-6 mr-2" />
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight font-headline">
              Renova Century Pulse
            </h1>
          </div>
          <Button variant="ghost" size="icon" asChild className="hover:bg-primary/90">
            <a href="#patient-list">
              <List className="w-5 h-5" />
              <span className="sr-only">Go to patient list</span>
            </a>
          </Button>
        </div>
      </header>
      <main className="flex-1">
        <div className="container py-4 sm:py-8 px-4 sm:px-6 lg:px-8">
          <PatientForm onRegisterSuccess={addPatient} allPatients={patients} />
          <div id="patient-list" className="mt-8 sm:mt-12">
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
      </main>
      <footer className="py-4 sm:py-6 mt-auto border-t">
        <div className="container text-center text-muted-foreground text-sm">
          &copy; {new Date().getFullYear()} Renova Century Pulse. All rights reserved.
        </div>
      </footer>
    </div>
  );
}
