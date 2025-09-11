
"use client";

import { useState, useEffect, useCallback } from 'react';
import { db, auth } from '@/lib/firebase';
import { collection, addDoc, getDocs, deleteDoc, doc, query, orderBy, writeBatch, setDoc, updateDoc } from 'firebase/firestore';
import { createUserWithEmailAndPassword, sendPasswordResetEmail } from 'firebase/auth';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import { Loader2, PlusCircle, Trash2, UserPlus, Users, Upload, Settings, ShieldCheck, KeyRound, Edit, Lock, Unlock, BadgeInfo, Atom } from 'lucide-react';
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import Papa from 'papaparse';
import * as XLSX from 'xlsx';
import { AppPermissions, AppPage, UserProfile } from '@/lib/types';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useAuth } from '@/context/auth-context';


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

const initialPermissions = (Object.keys(AppPermissions) as AppPage[]).reduce((acc, key) => {
    acc[key] = { read: false, write: false };
    return acc;
}, {} as { [K in AppPage]: { read: boolean; write: boolean } });

const RADIOLOGY_TESTS = ["CT", "X-RAY", "PET-CT", "MRI", "ULTRASOUND"];


export default function AdminPage() {
  const [departments, setDepartments] = useState<DepartmentWithDoctors[]>([]);
  const [newDepartment, setNewDepartment] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmittingUser, setIsSubmittingUser] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const { toast } = useToast();
  const { userProfile: adminProfile } = useAuth();


  // User Management State
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [newUserEmail, setNewUserEmail] = useState('');
  const [newEmployeeId, setNewEmployeeId] = useState('');
  const [newUserPassword, setNewUserPassword] = useState('');
  const [newUserPermissions, setNewUserPermissions] = useState(initialPermissions);
  const [selectedDepartments, setSelectedDepartments] = useState<Record<string, boolean>>({});
  const [selectedRadiologyTests, setSelectedRadiologyTests] = useState<Record<string, boolean>>({});

  
  // Edit User State
  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [editedEmployeeId, setEditedEmployeeId] = useState('');
  const [editedUserPermissions, setEditedUserPermissions] = useState(initialPermissions);
  const [editedSelectedDepartments, setEditedSelectedDepartments] = useState<Record<string, boolean>>({});
  const [editedSelectedRadiologyTests, setEditedSelectedRadiologyTests] = useState<Record<string, boolean>>({});
  const [isUpdatingUser, setIsUpdatingUser] = useState(false);
  

  const handleDepartmentSelection = (deptId: string) => {
    setSelectedDepartments(prev => ({ ...prev, [deptId]: !prev[deptId] }));
  };
  
  const handleRadiologyTestSelection = (test: string) => {
    setSelectedRadiologyTests(prev => ({ ...prev, [test]: !prev[test] }));
  };

  const handleSelectAllDepartments = () => {
    const areAllSelected = departments.every(dept => selectedDepartments[dept.id]);
    const newSelected: Record<string, boolean> = {};
    if (!areAllSelected) {
      departments.forEach(dept => {
        newSelected[dept.id] = true;
      });
    }
    setSelectedDepartments(newSelected);
  };
  
  const handlePermissionChange = (page: AppPage, type: 'read' | 'write', checked: boolean) => {
    setNewUserPermissions(prev => ({
        ...prev,
        [page]: {
            ...prev[page],
            [type]: checked
        }
    }));
  };

  const openEditDialog = (user: UserProfile) => {
    setEditingUser(user);
    setEditedEmployeeId(user.employeeId || '');
    setEditedUserPermissions(user.permissions || initialPermissions);
    const initialDeptSelection: Record<string, boolean> = {};
    if (user.departmentAccess) {
        const userDepts = user.departmentAccess.map(d => d.toUpperCase());
        departments.forEach(dept => {
            if (userDepts.includes(dept.name.toUpperCase())) {
                initialDeptSelection[dept.id] = true;
            }
        });
    }
    setEditedSelectedDepartments(initialDeptSelection);
    
    const initialRadioSelection: Record<string, boolean> = {};
    if (user.radiologyTestAccess) {
        user.radiologyTestAccess.forEach(test => {
            initialRadioSelection[test] = true;
        });
    }
    setEditedSelectedRadiologyTests(initialRadioSelection);

    setIsEditDialogOpen(true);
  };

  const handleEditPermissionChange = (page: AppPage, type: 'read' | 'write', checked: boolean) => {
    setEditedUserPermissions(prev => ({
        ...prev,
        [page]: {
            ...prev[page],
            [type]: checked
        }
    }));
  };

  const handleEditDepartmentSelection = (deptId: string) => {
    setEditedSelectedDepartments(prev => ({ ...prev, [deptId]: !prev[deptId] }));
  };
  
  const handleEditRadiologyTestSelection = (test: string) => {
    setEditedSelectedRadiologyTests(prev => ({...prev, [test]: !prev[test]}));
  };

  const handleEditSelectAllDepartments = () => {
    const areAllSelected = departments.every(dept => editedSelectedDepartments[dept.id]);
    const newSelected: Record<string, boolean> = {};
    if (!areAllSelected) {
      departments.forEach(dept => {
        newSelected[dept.id] = true;
      });
    }
    setEditedSelectedDepartments(newSelected);
  };

  const handleUpdateUser = async () => {
    if (!editingUser || !editedEmployeeId) {
        toast({ variant: 'destructive', title: 'Error', description: 'Employee ID cannot be empty.' });
        return;
    }
    setIsUpdatingUser(true);
    
    const selectedDeptNames = departments
      .filter(d => editedSelectedDepartments[d.id])
      .map(d => d.name);

    const selectedRadioTests = RADIOLOGY_TESTS.filter(test => editedSelectedRadiologyTests[test]);

    try {
        const userRef = doc(db, 'users', editingUser.uid);
        await updateDoc(userRef, {
            employeeId: editedEmployeeId,
            permissions: editedUserPermissions,
            departmentAccess: selectedDeptNames,
            radiologyTestAccess: selectedRadioTests
        });
        toast({ title: "Success", description: `Details for ${editingUser.email} updated.` });
        setIsEditDialogOpen(false);
        setEditingUser(null);
        fetchData();
    } catch(error: any) {
        toast({ variant: 'destructive', title: "Update Failed", description: error.message });
    } finally {
        setIsUpdatingUser(false);
    }
  };


    const handleCreateUser = async () => {
        setIsSubmittingUser(true);
        if (!newUserEmail || !newUserPassword || !newEmployeeId) {
            toast({ variant: 'destructive', title: 'Error', description: 'Email, Employee ID, and password are required.' });
            setIsSubmittingUser(false);
            return;
        }

        try {
            // Step 1: Create user in Firebase Auth
            const userCredential = await createUserWithEmailAndPassword(auth, newUserEmail, newUserPassword);
            const user = userCredential.user;

            // Step 2: Create user profile in Firestore
            const selectedDeptNames = departments
                .filter(d => selectedDepartments[d.id])
                .map(d => d.name);

            const selectedRadioTests = RADIOLOGY_TESTS.filter(test => selectedRadiologyTests[test]);
            
            const userProfile: Omit<UserProfile, 'uid'> = {
                email: user.email!,
                employeeId: newEmployeeId,
                permissions: newUserPermissions,
                departmentAccess: selectedDeptNames,
                radiologyTestAccess: selectedRadioTests,
                locked: false,
            };

            await setDoc(doc(db, "users", user.uid), userProfile);

            toast({
                title: 'Success',
                description: 'User created successfully. They will need to reset their password to log in.',
            });

            // Reset form
            setNewUserEmail('');
            setNewEmployeeId('');
            setNewUserPassword('');
            setNewUserPermissions(initialPermissions);
            setSelectedDepartments({});
            setSelectedRadiologyTests({});
            fetchData(); // Refresh user list

        } catch (error: any) {
            const errorCode = error.code;
            let errorMessage = "An unknown error occurred.";
            if (errorCode === 'auth/email-already-in-use') {
                errorMessage = 'This email address is already in use by another account.';
            } else if (errorCode === 'auth/invalid-email') {
                errorMessage = 'The email address is not valid.';
            } else if (errorCode === 'auth/weak-password') {
                errorMessage = 'The password is too weak. It must be at least 6 characters long.';
            } else {
                 errorMessage = error.message;
            }
            toast({ variant: 'destructive', title: 'User Creation Failed', description: errorMessage });
        } finally {
            setIsSubmittingUser(false);
        }
    };
    
    const handleResetPassword = async (email: string) => {
        try {
            await sendPasswordResetEmail(auth, email);
            toast({
                title: "Password Reset Email Sent",
                description: `A password reset link has been sent to ${email}.`,
            });
        } catch (error: any) {
             toast({
                variant: 'destructive',
                title: "Failed to Send Email",
                description: error.message,
            });
        }
    };

    const handleToggleLockUser = async (user: UserProfile) => {
        const userRef = doc(db, 'users', user.uid);
        const newLockState = !user.locked;
        try {
            await updateDoc(userRef, { locked: newLockState });
            toast({
                title: "Success",
                description: `User ${user.email} has been ${newLockState ? 'locked' : 'unlocked'}.`
            });
            fetchData();
        } catch (error: any) {
             toast({
                variant: 'destructive',
                title: "Action Failed",
                description: error.message,
            });
        }
    };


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

      // Fetch users
      const usersQuery = query(collection(db, 'users'), orderBy('email'));
      const usersSnapshot = await getDocs(usersQuery);
      const usersList = usersSnapshot.docs.map(doc => ({
        uid: doc.id,
        ...(doc.data() as Omit<UserProfile, 'uid'>),
      }));
      setUsers(usersList);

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

  const processAndUploadData = async (data: { Department?: string; DoctorName?: string }[]) => {
    try {
      if (!data.length || !data[0] || (!('Department' in data[0]) || !('DoctorName' in data[0]))) {
          throw new Error("Invalid file format. It must contain 'Department' and 'DoctorName' columns.");
      }

      const batch = writeBatch(db);

      const deptsSnapshot = await getDocs(collection(db, 'departments'));
      deptsSnapshot.forEach(doc => batch.delete(doc.ref));
      
      const docsSnapshot = await getDocs(collection(db, 'doctors'));
      docsSnapshot.forEach(doc => batch.delete(doc.ref));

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
          throw new Error("File does not contain any valid department data.");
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
      toast({ variant: 'destructive', title: 'Upload Failed', description: error.message || 'Could not process or upload the data.' });
    } finally {
      setIsUploading(false);
      setSelectedFile(null);
      const fileInput = document.getElementById('file-upload') as HTMLInputElement;
      if(fileInput) fileInput.value = "";
    }
  };

  const handleBulkUpload = async () => {
    if (!selectedFile) {
        toast({ variant: 'destructive', title: 'Error', description: 'Please select a file to upload.' });
        return;
    }
    setIsUploading(true);

    const reader = new FileReader();
    const fileType = selectedFile.type;
    const fileName = selectedFile.name;

    reader.onload = (event) => {
        const fileContent = event.target?.result;
        if (!fileContent) {
          toast({ variant: 'destructive', title: 'Error', description: 'Could not read file content.' });
          setIsUploading(false);
          return;
        }

        if (fileName.endsWith('.csv') || fileType === 'text/csv') {
            Papa.parse(fileContent as string, {
                header: true,
                skipEmptyLines: true,
                complete: (results) => {
                    processAndUploadData(results.data as any);
                },
                error: (error: any) => {
                    toast({ variant: 'destructive', title: 'Error', description: error.message || 'Failed to parse the CSV file.' });
                    setIsUploading(false);
                }
            });
        } else if (fileName.endsWith('.xlsx') || fileName.endsWith('.xls')) {
            try {
                const workbook = XLSX.read(fileContent, { type: 'array' });
                const sheetName = workbook.SheetNames[0];
                const worksheet = workbook.Sheets[sheetName];
                const jsonData = XLSX.utils.sheet_to_json(worksheet);
                processAndUploadData(jsonData as any);
            } catch (error: any) {
                toast({ variant: 'destructive', title: 'Error', description: error.message || 'Failed to parse the Excel file.' });
                setIsUploading(false);
            }
        } else {
             toast({ variant: 'destructive', title: 'Unsupported File', description: 'Please upload a CSV or XLSX file.' });
             setIsUploading(false);
        }
    };
    
    if (fileName.endsWith('.csv') || fileType === 'text/csv') {
      reader.readAsText(selectedFile);
    } else {
      reader.readAsArrayBuffer(selectedFile);
    }
  };


  return (
    <div className="space-y-4">
        <Accordion type="single" collapsible className="w-full" defaultValue='item-1'>
            <AccordionItem value="item-1">
                <AccordionTrigger>
                    <div className="flex items-center gap-3">
                        <Settings className="w-6 h-6 text-primary" />
                        <div>
                            <h3 className="text-lg font-semibold">Doctor & Department Management</h3>
                            <p className="text-sm text-muted-foreground">Manage master lists for doctors and departments.</p>
                        </div>
                    </div>
                </AccordionTrigger>
                <AccordionContent>
                    <div className="space-y-8 pt-4">
                        <Card className="shadow-lg">
                            <CardHeader>
                            <div className="flex items-center gap-3">
                                <Upload className="w-6 h-6 text-primary" />
                                <div>
                                <CardTitle>Bulk Data Management</CardTitle>
                                <CardDescription>
                                    Upload a CSV or XLSX file to replace all department and doctor data.
                                    The file must have two columns with headers: `Department` and `DoctorName`.
                                </CardDescription>
                                </div>
                            </div>
                            </CardHeader>
                            <CardContent className="space-y-4">
                            <Input id="file-upload" type="file" accept=".csv, application/vnd.openxmlformats-officedocument.spreadsheetml.sheet, application/vnd.ms-excel" onChange={handleFileChange} />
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
                        
                        <Card className="shadow-lg">
                            <CardHeader>
                            <div className="flex items-center gap-3">
                                <Users className="w-6 h-6 text-primary" />
                                <div>
                                <CardTitle>Departments & Doctors</CardTitle>
                                <CardDescription>Manage doctors within each department. You can add a new department using the form inside the accordion.</CardDescription>
                                </div>
                            </div>
                            </CardHeader>
                            <CardContent>
                            {isLoading ? (
                                    <div className="flex justify-center items-center py-10">
                                        <Loader2 className="h-8 w-8 animate-spin text-primary" />
                                    </div>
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
                                    <div className="border-t pt-4 mt-4">
                                        <h3 className="text-sm font-semibold mb-2">Add New Department</h3>
                                        <div className="flex gap-2">
                                            <Input
                                                placeholder="New Department Name"
                                                value={newDepartment}
                                                onChange={(e) => setNewDepartment(e.target.value)}
                                            />
                                            <Button onClick={handleAddDepartment}><PlusCircle className="mr-2 h-4 w-4" /> Add Department</Button>
                                        </div>
                                    </div>
                                </Accordion>
                                )}
                            </CardContent>
                        </Card>
                    </div>
                </AccordionContent>
            </AccordionItem>
             <AccordionItem value="item-2">
                <AccordionTrigger>
                    <div className="flex items-center gap-3">
                        <ShieldCheck className="w-6 h-6 text-primary" />
                        <div>
                            <h3 className="text-lg font-semibold">User & Permission Management</h3>
                            <p className="text-sm text-muted-foreground">Create users, assign roles, and manage access.</p>
                        </div>
                    </div>
                </AccordionTrigger>
                <AccordionContent>
                   <div className="space-y-8 pt-4">
                       <Card className="shadow-lg">
                           <CardHeader>
                               <CardTitle>Create New User</CardTitle>
                               <CardDescription>Create a new user account and set their initial permissions.</CardDescription>
                           </CardHeader>
                           <CardContent className="space-y-4">
                               <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <Input placeholder="User Email" type="email" value={newUserEmail} onChange={(e) => setNewUserEmail(e.target.value)} />
                                    <Input placeholder="Employee ID" type="text" value={newEmployeeId} onChange={(e) => setNewEmployeeId(e.target.value)} />
                               </div>
                                <Input placeholder="Initial Password (min. 6 characters)" type="password" value={newUserPassword} onChange={(e) => setNewUserPassword(e.target.value)} />
                               <div>
                                   <Label className="font-semibold text-sm">Page Permissions</Label>
                                   <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-2 p-4 border rounded-md">
                                        {(Object.keys(AppPermissions) as AppPage[]).map((key) => (
                                            <div key={key} className="space-y-2">
                                                <Label className="font-medium">{AppPermissions[key]}</Label>
                                                <div className="flex items-center gap-4">
                                                    <div className="flex items-center gap-1.5">
                                                        <Checkbox 
                                                            id={`${key}-read`} 
                                                            checked={newUserPermissions[key]?.read || false}
                                                            onCheckedChange={(checked) => handlePermissionChange(key, 'read', !!checked)}
                                                        />
                                                        <Label htmlFor={`${key}-read`} className="text-xs font-normal">View</Label>
                                                    </div>
                                                     <div className="flex items-center gap-1.5">
                                                        <Checkbox 
                                                            id={`${key}-write`}
                                                            checked={newUserPermissions[key]?.write || false}
                                                            onCheckedChange={(checked) => handlePermissionChange(key, 'write', !!checked)}
                                                        />
                                                        <Label htmlFor={`${key}-write`} className="text-xs font-normal">Edit</Label>
                                                    </div>
                                                </div>
                                            </div>
                                        ))}
                                   </div>
                               </div>
                               <div className="space-y-2">
                                   <Label className="font-semibold text-sm">Doctor View Department Access</Label>
                                   <div className="p-4 border rounded-md space-y-2">
                                       <div className="flex items-center justify-between">
                                           <Label htmlFor="select-all-depts" className="font-medium">All Departments</Label>
                                           <Checkbox
                                               id="select-all-depts"
                                               onCheckedChange={handleSelectAllDepartments}
                                               checked={departments.length > 0 && departments.every(dept => selectedDepartments[dept.id])}
                                           />
                                       </div>
                                       <hr />
                                       <div className="grid grid-cols-2 md:grid-cols-3 gap-2 max-h-48 overflow-y-auto">
                                           {departments.map(dept => (
                                               <div key={dept.id} className="flex items-center gap-2">
                                                   <Checkbox
                                                       id={`dept-${dept.id}`}
                                                       checked={!!selectedDepartments[dept.id]}
                                                       onCheckedChange={() => handleDepartmentSelection(dept.id)}
                                                   />
                                                   <Label htmlFor={`dept-${dept.id}`} className="text-sm font-normal">{dept.name}</Label>
                                               </div>
                                           ))}
                                       </div>
                                   </div>
                                   <p className="text-xs text-muted-foreground">
                                       Only applies if "Doctor View" permission is given. Restricts the user to specific departments.
                                   </p>
                               </div>
                               <div className="space-y-2">
                                   <Label className="font-semibold text-sm flex items-center gap-2"><Atom /> Radiology Test Access</Label>
                                    <div className="grid grid-cols-2 md:grid-cols-3 gap-2 p-4 border rounded-md">
                                       {RADIOLOGY_TESTS.map(test => (
                                            <div key={`new-radio-${test}`} className="flex items-center gap-2">
                                               <Checkbox
                                                   id={`new-radio-cb-${test}`}
                                                   checked={!!selectedRadiologyTests[test]}
                                                   onCheckedChange={() => handleRadiologyTestSelection(test)}
                                               />
                                               <Label htmlFor={`new-radio-cb-${test}`} className="text-sm font-normal">{test}</Label>
                                           </div>
                                       ))}
                                   </div>
                                   <p className="text-xs text-muted-foreground">
                                       Only applies if "Radiology" permission is given. Restricts the user to specific test types.
                                   </p>
                               </div>
                               <Button onClick={handleCreateUser} disabled={isSubmittingUser}>
                                 {isSubmittingUser ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <UserPlus className="mr-2 h-4 w-4" />}
                                 Create User
                                </Button>
                           </CardContent>
                       </Card>

                       <Card className="shadow-lg">
                           <CardHeader>
                               <CardTitle>Existing Users</CardTitle>
                               <CardDescription>Manage permissions, lock accounts, or change passwords for existing users.</CardDescription>
                           </CardHeader>
                           <CardContent>
                                {isLoading ? (
                                    <div className="flex justify-center items-center py-6">
                                        <Loader2 className="h-6 w-6 animate-spin text-primary" />
                                    </div>
                                ) : users.length === 0 ? (
                                    <div className="border rounded-md p-4 text-center text-muted-foreground">
                                        No users found. Create the first user above.
                                    </div>
                                ) : (
                                    <Table>
                                        <TableHeader>
                                            <TableRow>
                                                <TableHead>Email</TableHead>
                                                <TableHead>Employee ID</TableHead>
                                                <TableHead>Status</TableHead>
                                                <TableHead className="text-right">Actions</TableHead>
                                            </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                            {users.map((user) => (
                                                <TableRow key={user.uid}>
                                                    <TableCell className="font-medium">{user.email}</TableCell>
                                                    <TableCell>
                                                        <Badge variant="outline">{user.employeeId}</Badge>
                                                    </TableCell>
                                                    <TableCell>
                                                        <Badge variant={user.locked ? 'destructive' : 'default'}>
                                                            {user.locked ? 'Locked' : 'Active'}
                                                        </Badge>
                                                    </TableCell>
                                                    <TableCell className="text-right">
                                                        <div className="flex gap-2 justify-end">
                                                            <Button variant="outline" size="sm" onClick={() => openEditDialog(user)}>
                                                                <Edit className="mr-2 h-4 w-4" /> Edit
                                                            </Button>
                                                            <AlertDialog>
                                                                <AlertDialogTrigger asChild>
                                                                    <Button variant="outline" size="sm" disabled={user.uid === adminProfile?.uid}>
                                                                        {user.locked ? <Unlock className="mr-2 h-4 w-4" /> : <Lock className="mr-2 h-4 w-4" />} {user.locked ? 'Unlock' : 'Lock'}
                                                                    </Button>
                                                                </AlertDialogTrigger>
                                                                <AlertDialogContent>
                                                                    <AlertDialogHeader>
                                                                        <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                                                                        <AlertDialogDescription>
                                                                            This will {user.locked ? 'unlock' : 'lock'} the account for {user.email}. They will {user.locked ? 'regain' : 'lose'} access immediately.
                                                                        </AlertDialogDescription>
                                                                    </AlertDialogHeader>
                                                                    <AlertDialogFooter>
                                                                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                                                                        <AlertDialogAction onClick={() => handleToggleLockUser(user)}>Confirm</AlertDialogAction>
                                                                    </AlertDialogFooter>
                                                                </AlertDialogContent>
                                                            </AlertDialog>
                                                             <AlertDialog>
                                                                <AlertDialogTrigger asChild>
                                                                    <Button variant="outline" size="sm">
                                                                        <KeyRound className="mr-2 h-4 w-4" /> Password
                                                                    </Button>
                                                                </AlertDialogTrigger>
                                                                <AlertDialogContent>
                                                                    <AlertDialogHeader>
                                                                        <AlertDialogTitle>Reset Password?</AlertDialogTitle>
                                                                        <AlertDialogDescription>
                                                                            This will send a password reset link to {user.email}. Are you sure you want to proceed?
                                                                        </AlertDialogDescription>
                                                                    </AlertDialogHeader>
                                                                    <AlertDialogFooter>
                                                                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                                                                        <AlertDialogAction onClick={() => handleResetPassword(user.email)}>Send Link</AlertDialogAction>
                                                                    </AlertDialogFooter>
                                                                </AlertDialogContent>
                                                            </AlertDialog>
                                                        </div>
                                                    </TableCell>
                                                </TableRow>
                                            ))}
                                        </TableBody>
                                    </Table>
                                )}
                           </CardContent>
                       </Card>
                   </div>
                </AccordionContent>
            </AccordionItem>
        </Accordion>
        
        <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
            <DialogContent className="sm:max-w-2xl">
                <DialogHeader>
                <DialogTitle>Edit User: {editingUser?.email}</DialogTitle>
                <DialogDescription>
                    Adjust Employee ID, page access, and department restrictions for this user.
                </DialogDescription>
                </DialogHeader>
                <div className="space-y-4 py-4 max-h-[60vh] overflow-y-auto pr-4">
                    <div className="space-y-2">
                        <Label htmlFor="edit-employee-id" className="font-semibold text-sm">Employee ID</Label>
                        <Input 
                            id="edit-employee-id"
                            value={editedEmployeeId}
                            onChange={(e) => setEditedEmployeeId(e.target.value)}
                            placeholder="e.g., RCH1234"
                        />
                    </div>
                    <div>
                        <Label className="font-semibold text-sm">Page Permissions</Label>
                        <div className="grid grid-cols-2 md:grid-cols-3 gap-4 mt-2 p-4 border rounded-md">
                            {(Object.keys(AppPermissions) as AppPage[]).map((key) => (
                                <div key={key} className="space-y-2">
                                    <Label className="font-medium">{AppPermissions[key]}</Label>
                                    <div className="flex items-center gap-4">
                                        <div className="flex items-center gap-1.5">
                                            <Checkbox 
                                                id={`edit-${key}-read`} 
                                                checked={editedUserPermissions[key]?.read || false}
                                                onCheckedChange={(checked) => handleEditPermissionChange(key, 'read', !!checked)}
                                            />
                                            <Label htmlFor={`edit-${key}-read`} className="text-xs font-normal">View</Label>
                                        </div>
                                        <div className="flex items-center gap-1.5">
                                            <Checkbox 
                                                id={`edit-${key}-write`}
                                                checked={editedUserPermissions[key]?.write || false}
                                                onCheckedChange={(checked) => handleEditPermissionChange(key, 'write', !!checked)}
                                            />
                                            <Label htmlFor={`edit-${key}-write`} className="text-xs font-normal">Edit</Label>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                    <div className="space-y-2">
                        <Label className="font-semibold text-sm">Doctor View Department Access</Label>
                        <div className="p-4 border rounded-md space-y-2">
                            <div className="flex items-center justify-between">
                                <Label htmlFor="edit-select-all-depts" className="font-medium">All Departments</Label>
                                <Checkbox
                                    id="edit-select-all-depts"
                                    onCheckedChange={handleEditSelectAllDepartments}
                                    checked={departments.length > 0 && departments.every(dept => editedSelectedDepartments[dept.id])}
                                />
                            </div>
                            <hr />
                            <div className="grid grid-cols-2 md:grid-cols-3 gap-2 max-h-48 overflow-y-auto">
                                {departments.map(dept => (
                                    <div key={`edit-dept-${dept.id}`} className="flex items-center gap-2">
                                        <Checkbox
                                            id={`edit-dept-cb-${dept.id}`}
                                            checked={!!editedSelectedDepartments[dept.id]}
                                            onCheckedChange={() => handleEditDepartmentSelection(dept.id)}
                                        />
                                        <Label htmlFor={`edit-dept-cb-${dept.id}`} className="text-sm font-normal">{dept.name}</Label>
                                    </div>
                                ))}
                            </div>
                        </div>
                    </div>
                     <div className="space-y-2">
                        <Label className="font-semibold text-sm flex items-center gap-2"><Atom /> Radiology Test Access</Label>
                        <div className="grid grid-cols-2 md:grid-cols-3 gap-2 p-4 border rounded-md">
                           {RADIOLOGY_TESTS.map(test => (
                                <div key={`edit-radio-${test}`} className="flex items-center gap-2">
                                   <Checkbox
                                       id={`edit-radio-cb-${test}`}
                                       checked={!!editedSelectedRadiologyTests[test]}
                                       onCheckedChange={() => handleEditRadiologyTestSelection(test)}
                                   />
                                   <Label htmlFor={`edit-radio-cb-${test}`} className="text-sm font-normal">{test}</Label>
                               </div>
                           ))}
                       </div>
                    </div>
                </div>
                <DialogFooter>
                <Button variant="outline" onClick={() => setIsEditDialogOpen(false)}>Cancel</Button>
                <Button onClick={handleUpdateUser} disabled={isUpdatingUser}>
                    {isUpdatingUser && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Save Changes
                </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    </div>
  );
}

    
