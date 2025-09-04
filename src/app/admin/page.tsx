
"use client";

import { useState, useEffect, useCallback } from 'react';
import { db } from '@/lib/firebase';
import { collection, addDoc, getDocs, deleteDoc, doc, query, orderBy, where } from 'firebase/firestore';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { Loader2, PlusCircle, Trash2, List, UserPlus } from 'lucide-react';

interface Department {
  id: string;
  name: string;
}

interface Doctor {
  id: string;
  name: string;
  department: string;
}

export default function AdminPage() {
  const [departments, setDepartments] = useState<Department[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [newDepartment, setNewDepartment] = useState('');
  const [newDoctorName, setNewDoctorName] = useState('');
  const [selectedDept, setSelectedDept] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const { toast } = useToast();

  const fetchData = useCallback(async () => {
    setIsLoading(true);
    try {
      const deptQuery = query(collection(db, 'departments'), orderBy('name'));
      const deptSnapshot = await getDocs(deptQuery);
      setDepartments(deptSnapshot.docs.map(doc => ({ id: doc.id, name: doc.data().name })));

      const doctorSnapshot = await getDocs(collection(db, 'doctors'));
      const doctorData = doctorSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Doctor));
      
      // Sort doctors on the client-side
      doctorData.sort((a, b) => {
        if (a.department < b.department) return -1;
        if (a.department > b.department) return 1;
        if (a.name < b.name) return -1;
        if (a.name > b.name) return 1;
        return 0;
      });

      setDoctors(doctorData);

    } catch (error) {
      console.error("Error fetching data:", error);
      toast({ variant: 'destructive', title: 'Error', description: 'Failed to fetch data from Firestore.' });
    } finally {
      setIsLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleAddDepartment = async () => {
    if (!newDepartment.trim()) {
      toast({ variant: 'destructive', title: 'Error', description: 'Department name cannot be empty.' });
      return;
    }
    try {
      await addDoc(collection(db, 'departments'), { name: newDepartment.toUpperCase() });
      setNewDepartment('');
      toast({ title: 'Success', description: 'Department added successfully.' });
      fetchData();
    } catch (error) {
      console.error("Error adding department: ", error);
      toast({ variant: 'destructive', title: 'Error', description: 'Could not add department.' });
    }
  };
  
  const handleDeleteDepartment = async (id: string) => {
    const departmentToDelete = departments.find(d => d.id === id);
    if (!departmentToDelete) return;

    const doctorsInDept = doctors.filter(d => d.department === departmentToDelete.name);
    if (doctorsInDept.length > 0) {
        toast({ variant: 'destructive', title: 'Cannot Delete', description: 'Delete all doctors in this department before deleting the department.' });
        return;
    }

    try {
      await deleteDoc(doc(db, 'departments', id));
      toast({ title: 'Success', description: 'Department deleted successfully.' });
      fetchData();
    } catch (error) {
      console.error("Error deleting department: ", error);
      toast({ variant: 'destructive', title: 'Error', description: 'Could not delete department.' });
    }
  };

  const handleAddDoctor = async () => {
    if (!newDoctorName.trim() || !selectedDept) {
      toast({ variant: 'destructive', title: 'Error', description: 'Doctor name and department are required.' });
      return;
    }
    try {
      await addDoc(collection(db, 'doctors'), { name: newDoctorName.toUpperCase(), department: selectedDept });
      setNewDoctorName('');
      setSelectedDept('');
      toast({ title: 'Success', description: 'Doctor added successfully.' });
      fetchData();
    } catch (error) {
      console.error("Error adding doctor: ", error);
      toast({ variant: 'destructive', title: 'Error', description: 'Could not add doctor.' });
    }
  };

  const handleDeleteDoctor = async (id: string) => {
    try {
      await deleteDoc(doc(db, 'doctors', id));
      toast({ title: 'Success', description: 'Doctor deleted successfully.' });
      fetchData();
    } catch (error) {
      console.error("Error deleting doctor: ", error);
      toast({ variant: 'destructive', title: 'Error', description: 'Could not delete doctor.' });
    }
  };

  return (
    <div className="grid gap-8 md:grid-cols-2">
      {/* Department Management Card */}
      <Card className="shadow-lg">
        <CardHeader>
          <div className="flex items-center gap-3">
            <List className="w-6 h-6 text-primary" />
            <div>
              <CardTitle>Department Management</CardTitle>
              <CardDescription>Add, view, or remove departments.</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex gap-2">
            <Input
              placeholder="New Department Name"
              value={newDepartment}
              onChange={(e) => setNewDepartment(e.target.value)}
            />
            <Button onClick={handleAddDepartment}><PlusCircle className="mr-2 h-4 w-4" /> Add</Button>
          </div>
          <div className="space-y-2 rounded-md border p-2 max-h-60 overflow-y-auto">
            {isLoading ? <Loader2 className="mx-auto my-4 h-6 w-6 animate-spin" /> : departments.length === 0 ? <p className="text-sm text-muted-foreground text-center p-2">No departments found.</p> : departments.map(dept => (
              <div key={dept.id} className="flex items-center justify-between p-2 rounded-md hover:bg-secondary">
                <span className="font-medium text-sm">{dept.name}</span>
                <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => handleDeleteDepartment(dept.id)}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
      
      {/* Doctor Management Card */}
      <Card className="shadow-lg">
        <CardHeader>
           <div className="flex items-center gap-3">
            <UserPlus className="w-6 h-6 text-primary" />
            <div>
              <CardTitle>Doctor Management</CardTitle>
              <CardDescription>Add, view, or remove doctors.</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <Input
              placeholder="New Doctor Name"
              value={newDoctorName}
              onChange={(e) => setNewDoctorName(e.target.value)}
            />
            <Select value={selectedDept} onValueChange={setSelectedDept}>
              <SelectTrigger>
                <SelectValue placeholder="Select Department" />
              </SelectTrigger>
              <SelectContent>
                {departments.map(dept => (
                  <SelectItem key={dept.id} value={dept.name}>{dept.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
           <Button onClick={handleAddDoctor} className="w-full"><PlusCircle className="mr-2 h-4 w-4" /> Add Doctor</Button>
          <div className="space-y-2 rounded-md border p-2 max-h-60 overflow-y-auto">
            {isLoading ? <Loader2 className="mx-auto my-4 h-6 w-6 animate-spin" /> : doctors.length === 0 ? <p className="text-sm text-muted-foreground text-center p-2">No doctors found.</p> : doctors.map(doc => (
              <div key={doc.id} className="flex items-center justify-between p-2 rounded-md hover:bg-secondary">
                <div>
                  <span className="font-medium text-sm">{doc.name}</span>
                  <p className="text-xs text-muted-foreground">{doc.department}</p>
                </div>
                <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive" onClick={() => handleDeleteDoctor(doc.id)}>
                  <Trash2 className="h-4 w-4" />
                </Button>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
