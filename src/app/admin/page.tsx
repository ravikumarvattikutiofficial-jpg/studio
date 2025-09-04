
"use client";

import { useState, useEffect, useCallback } from 'react';
import { db } from '@/lib/firebase';
import { collection, addDoc, getDocs, deleteDoc, doc, query, orderBy, writeBatch } from 'firebase/firestore';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import { Loader2, PlusCircle, Trash2, Building, UserPlus, Users, Upload } from 'lucide-react';
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '@/components/ui/accordion';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import Papa from 'papaparse';


interface Department {
  id: string;
  name: string;
}

interface Doctor {
  id: string;
  name: string;
  department: string;
}

interface DepartmentWithDoctors extends Department {
    doctors: Doctor[];
    newDoctorName: string;
}


export default function AdminPage() {
  const [departments, setDepartments] = useState<DepartmentWithDoctors[]>([]);
  const [newDepartment, setNewDepartment] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const { toast } = useToast();

  const fetchData = useCallback(async () => {
    setIsLoading(true);
    try {
      const deptQuery = query(collection(db, 'departments'), orderBy('name'));
      const deptSnapshot = await getDocs(deptQuery);
      const depts = deptSnapshot.docs.map(doc => ({ id: doc.id, name: doc.data().name, doctors: [], newDoctorName: '' }));

      const doctorSnapshot = await getDocs(collection(db, 'doctors'));
      const allDoctors = doctorSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Doctor));
      
      depts.forEach(dept => {
          dept.doctors = allDoctors
              .filter(doctor => doctor.department && doctor.department.toUpperCase() === dept.name.toUpperCase())
              .sort((a, b) => a.name.localeCompare(b.name));
      });

      setDepartments(depts);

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
      await addDoc(collection(db, 'departments'), { name: newDepartment.toUpperCase(), name_lc: newDepartment.toLowerCase() });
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

    if (departmentToDelete.doctors.length > 0) {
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

  const handleAddDoctor = async (department: DepartmentWithDoctors) => {
    const { newDoctorName, name: departmentName } = department;
    if (!newDoctorName.trim()) {
      toast({ variant: 'destructive', title: 'Error', description: 'Doctor name cannot be empty.' });
      return;
    }
    try {
      await addDoc(collection(db, 'doctors'), { name: newDoctorName.toUpperCase(), department: departmentName });
      
      handleDoctorNameChange(department.id, '');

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

  const handleDoctorNameChange = (departmentId: string, value: string) => {
      setDepartments(prevDepts => 
        prevDepts.map(d => 
            d.id === departmentId ? { ...d, newDoctorName: value } : d
        )
      );
  };

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    if (event.target.files) {
        setSelectedFile(event.target.files[0]);
    }
  };

  const handleBulkUpload = async () => {
    if (!selectedFile) {
        toast({ variant: 'destructive', title: 'Error', description: 'Please select a CSV file to upload.' });
        return;
    }
    setIsUploading(true);

    Papa.parse(selectedFile, {
        header: true,
        skipEmptyLines: true,
        complete: async (results) => {
            try {
                const data = results.data as { Department?: string, DoctorName?: string }[];
                if (!data.length || !results.meta.fields?.includes('Department') || !results.meta.fields?.includes('DoctorName')) {
                    throw new Error("Invalid CSV format. It must contain 'Department' and 'DoctorName' columns.");
                }

                const batch = writeBatch(db);

                // Clear existing data
                const deptsSnapshot = await getDocs(collection(db, 'departments'));
                deptsSnapshot.forEach(doc => batch.delete(doc.ref));
                
                const docsSnapshot = await getDocs(collection(db, 'doctors'));
                docsSnapshot.forEach(doc => batch.delete(doc.ref));

                // Prepare new data
                const newDepartments = new Set<string>();
                const newDoctors: { name: string, department: string }[] = [];

                data.forEach(row => {
                    const dept = row.Department?.trim().toUpperCase();
                    const docName = row.DoctorName?.trim().toUpperCase();

                    if (dept) {
                        newDepartments.add(dept);
                        if (docName) {
                            newDoctors.push({ name: docName, department: dept });
                        }
                    }
                });
                
                if (newDepartments.size === 0) {
                    throw new Error("CSV file does not contain any valid department data.");
                }

                newDepartments.forEach(deptName => {
                    const deptRef = doc(collection(db, 'departments'));
                    batch.set(deptRef, { name: deptName, name_lc: deptName.toLowerCase() });
                });

                newDoctors.forEach(doctor => {
                    const docRef = doc(collection(db, 'doctors'));
                    batch.set(docRef, { name: doctor.name, department: doctor.department });
                });
                
                await batch.commit();

                toast({ title: 'Success', description: 'Data replaced successfully.' });
                fetchData();
            } catch (error: any) {
                toast({ variant: 'destructive', title: 'Upload Failed', description: error.message || 'Could not parse or upload the data.' });
            } finally {
                setIsUploading(false);
                setSelectedFile(null);
                 // Reset file input
                const fileInput = document.getElementById('csv-upload') as HTMLInputElement;
                if(fileInput) fileInput.value = "";
            }
        },
        error: (error: any) => {
            toast({ variant: 'destructive', title: 'Error', description: error.message || 'Failed to parse the file.' });
            setIsUploading(false);
        }
    });
  };


  return (
    <div className="space-y-8">
      <Card className="shadow-lg">
        <CardHeader>
          <div className="flex items-center gap-3">
            <Building className="w-6 h-6 text-primary" />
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
            <Button onClick={handleAddDepartment}><PlusCircle className="mr-2 h-4 w-4" /> Add Department</Button>
          </div>
        </CardContent>
      </Card>
      
      <Card className="shadow-lg">
        <CardHeader>
           <div className="flex items-center gap-3">
            <Users className="w-6 h-6 text-primary" />
            <div>
              <CardTitle>Departments & Doctors</CardTitle>
              <CardDescription>Manage doctors within each department.</CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent>
           {isLoading ? (
                <div className="flex justify-center items-center py-10">
                    <Loader2 className="h-8 w-8 animate-spin text-primary" />
                </div>
            ) : departments.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center p-4">No departments found. Add a department or use the bulk upload tool.</p>
            ) : (
                <Accordion type="single" collapsible className="w-full">
                    {departments.map((dept) => (
                        <AccordionItem value={dept.id} key={dept.id}>
                            <div className="flex items-center justify-between hover:bg-secondary/50 rounded-md">
                                <AccordionTrigger className="flex-1 px-4 py-3 text-sm font-semibold">
                                    <div className="flex items-center gap-3">
                                        <span>{dept.name}</span>
                                        <span className="text-xs font-normal text-muted-foreground bg-secondary px-2 py-0.5 rounded-full">
                                            {dept.doctors.length} {dept.doctors.length === 1 ? 'doctor' : 'doctors'}
                                        </span>
                                    </div>
                                </AccordionTrigger>
                                <AlertDialog>
                                  <AlertDialogTrigger asChild>
                                    <Button variant="ghost" size="icon" className="h-8 w-8 mr-2 text-destructive" disabled={dept.doctors.length > 0}>
                                        <Trash2 className="h-4 w-4" />
                                    </Button>
                                  </AlertDialogTrigger>
                                  <AlertDialogContent>
                                    <AlertDialogHeader>
                                      <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                                      <AlertDialogDescription>
                                        This will permanently delete the department. This action cannot be undone.
                                      </AlertDialogDescription>
                                    </AlertDialogHeader>
                                    <AlertDialogFooter>
                                      <AlertDialogCancel>Cancel</AlertDialogCancel>
                                      <AlertDialogAction onClick={() => handleDeleteDepartment(dept.id)}>Continue</AlertDialogAction>
                                    </AlertDialogFooter>
                                  </AlertDialogContent>
                                </AlertDialog>
                            </div>
                            <AccordionContent className="p-4 bg-secondary/30 rounded-b-md border-t">
                                <div className="space-y-4">
                                     <div className="space-y-2">
                                        <h4 className="text-sm font-semibold flex items-center gap-2"><UserPlus className="h-4 w-4"/> Add New Doctor</h4>
                                        <div className="flex gap-2">
                                            <Input
                                                placeholder="New Doctor Name"
                                                value={dept.newDoctorName}
                                                onChange={(e) => handleDoctorNameChange(dept.id, e.target.value)}
                                            />
                                            <Button size="sm" onClick={() => handleAddDoctor(dept)}>
                                                <PlusCircle className="mr-2 h-4 w-4" /> Add
                                            </Button>
                                        </div>
                                     </div>
                                     <div className="space-y-2">
                                        {dept.doctors.length > 0 ? dept.doctors.map(doctor => (
                                            <div key={doctor.id} className="flex items-center justify-between p-2 rounded-md bg-background hover:shadow-sm">
                                                <span className="font-medium text-sm">{doctor.name}</span>
                                                <AlertDialog>
                                                  <AlertDialogTrigger asChild>
                                                     <Button variant="ghost" size="icon" className="h-8 w-8 text-destructive">
                                                        <Trash2 className="h-4 w-4" />
                                                     </Button>
                                                  </AlertDialogTrigger>
                                                  <AlertDialogContent>
                                                    <AlertDialogHeader>
                                                      <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                                                      <AlertDialogDescription>
                                                        This will permanently delete the doctor. This action cannot be undone.
                                                      </AlertDialogDescription>
                                                    </AlertDialogHeader>
                                                    <AlertDialogFooter>
                                                      <AlertDialogCancel>Cancel</AlertDialogCancel>
                                                      <AlertDialogAction onClick={() => handleDeleteDoctor(doctor.id)}>Continue</AlertDialogAction>
                                                    </AlertDialogFooter>
                                                  </AlertDialogContent>
                                                </AlertDialog>
                                            </div>
                                        )) : (
                                            <p className="text-sm text-muted-foreground text-center p-2">No doctors in this department yet.</p>
                                        )}
                                     </div>
                                </div>
                            </AccordionContent>
                        </AccordionItem>
                    ))}
                </Accordion>
            )}
        </CardContent>
      </Card>

      <Card className="shadow-lg">
        <CardHeader>
          <div className="flex items-center gap-3">
            <Upload className="w-6 h-6 text-primary" />
            <div>
              <CardTitle>Bulk Data Management</CardTitle>
              <CardDescription>
                Upload a CSV file to replace all department and doctor data.
                The file must have two columns: `Department` and `DoctorName`.
              </CardDescription>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <Input id="csv-upload" type="file" accept=".csv" onChange={handleFileChange} />
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <Button disabled={!selectedFile || isUploading}>
                  {isUploading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Upload className="mr-2 h-4 w-4"/>}
                  Upload & Replace Data
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
                  <AlertDialogDescription>
                    This action is irreversible. It will permanently delete all current departments and doctors and replace them with the data from your file.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>Cancel</AlertDialogCancel>
                  <AlertDialogAction onClick={handleBulkUpload}>Continue</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
        </CardContent>
      </Card>
    </div>
  );
}
