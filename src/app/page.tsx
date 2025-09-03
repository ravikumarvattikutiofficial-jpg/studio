"use client";

import { useState, useEffect, useCallback } from 'react';
import { ClipboardPlus, List, Loader2 } from 'lucide-react';
import { PatientForm } from '@/components/patient-form';
import { PatientList } from '@/components/patient-list';
import type { Patient } from '@/lib/types';
import { Button } from '@/components/ui/button';

const PATIENTS_STORAGE_KEY = 'medi-register-patients';

export default function Home() {
  const [patients, setPatients] = useState<Patient[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    try {
      const storedPatients = localStorage.getItem(PATIENTS_STORAGE_KEY);
      if (storedPatients) {
        setPatients(JSON.parse(storedPatients));
      }
    } catch (error) {
      console.error("Failed to load patients from local storage:", error);
    } finally {
      setIsLoading(false);
    }
  }, []);

  const addPatient = useCallback((patient: Patient) => {
    setPatients(prevPatients => {
      const newPatients = [patient, ...prevPatients];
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
          <PatientForm onRegisterSuccess={addPatient} />
          <div id="patient-list" className="mt-12">
             <h2 className="text-2xl font-bold tracking-tight text-center font-headline text-foreground mb-6">
              Registered Patients
            </h2>
            {isLoading ? (
              <div className="flex justify-center items-center py-10">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
              </div>
            ) : (
              <PatientList patients={patients} />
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
