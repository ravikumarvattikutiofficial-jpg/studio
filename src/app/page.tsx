"use client";

import { useState, useEffect, useCallback } from 'react';
import { ClipboardPlus, List, Loader2, Search } from 'lucide-react';
import { PatientForm } from '@/components/patient-form';
import { PatientList } from '@/components/patient-list';
import type { Patient } from '@/lib/types';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { DateRangePicker } from '@/components/date-range-picker';
import type { DateRange } from 'react-day-picker';

const PATIENTS_STORAGE_KEY = 'medi-register-patients';

export default function Home() {
  const [patients, setPatients] = useState<Patient[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [filteredPatients, setFilteredPatients] = useState<Patient[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [dateRange, setDateRange] = useState<DateRange | undefined>();

  useEffect(() => {
    try {
      const storedPatients = localStorage.getItem(PATIENTS_STORAGE_KEY);
      if (storedPatients) {
        const parsedPatients = JSON.parse(storedPatients);
        setPatients(parsedPatients);
        setFilteredPatients(parsedPatients);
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

    if (dateRange?.from && dateRange?.to) {
        newFilteredPatients = newFilteredPatients.filter(p => {
            const patientDate = new Date(p.registeredAt);
            return patientDate >= dateRange.from! && patientDate <= dateRange.to!;
        });
    }

    setFilteredPatients(newFilteredPatients);
  }, [searchTerm, dateRange, patients]);


  const addPatient = useCallback((patient: Patient) => {
    setPatients(prevPatients => {
      const existingPatientIndex = prevPatients.findIndex(p => p.umrno === patient.umrno);
      let newPatients;

      if (existingPatientIndex !== -1) {
        // Update existing patient for a new appointment
        newPatients = [...prevPatients];
        newPatients[existingPatientIndex] = patient;
      } else {
        // Add new patient
        newPatients = [patient, ...prevPatients];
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
      <header className="sticky top-0 z-40 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="container flex items-center justify-between h-16">
          <div className="flex items-center">
            <ClipboardPlus className="w-6 h-6 mr-2 text-primary" />
            <h1 className="text-2xl font-bold tracking-tight font-headline text-foreground">
              MediRegister
            </h1>
          </div>
          <Button variant="ghost" size="icon" asChild>
            <a href="#patient-list">
              <List className="w-5 h-5" />
              <span className="sr-only">Go to patient list</span>
            </a>
          </Button>
        </div>
      </header>
      <main className="flex-1">
        <div className="container py-8">
          <PatientForm onRegisterSuccess={addPatient} allPatients={patients} />
          <div id="patient-list" className="mt-12">
            <h2 className="text-2xl font-bold tracking-tight text-center font-headline text-foreground mb-6">
              Registered Patients / Appointments
            </h2>
            <div className="max-w-4xl mx-auto p-4 mb-6 bg-card rounded-lg shadow-md">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="relative">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-muted-foreground" />
                        <Input
                            placeholder="Search by Name, UMR, Phone..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="pl-10"
                        />
                    </div>
                    <DateRangePicker date={dateRange} onDateChange={setDateRange} />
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
      <footer className="py-6 mt-auto border-t">
        <div className="container text-center text-muted-foreground text-sm">
          &copy; {new Date().getFullYear()} MediRegister. All rights reserved.
        </div>
      </footer>
    </div>
  );
}
