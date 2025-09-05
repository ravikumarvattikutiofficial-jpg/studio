
"use client";

import { useState, useRef, useEffect, useCallback } from 'react';
import { useToast } from './use-toast';

export function useCamera() {
    const { toast } = useToast();
    const videoRef = useRef<HTMLVideoElement>(null);
    const [photo, setPhoto] = useState<string | null>(null);
    const [stream, setStream] = useState<MediaStream | null>(null);
    const [hasCameraPermission, setHasCameraPermission] = useState<boolean | null>(null);

    const getCameraPermission = useCallback(async () => {
        if (stream) {
            // If stream exists, it might be from a previous session, just re-assign it.
             if (videoRef.current) videoRef.current.srcObject = stream;
            return;
        }

        try {
            const mediaStream = await navigator.mediaDevices.getUserMedia({ video: true });
            setStream(mediaStream);
            setHasCameraPermission(true);
        } catch (error) {
            console.error('Error accessing camera:', error);
            setHasCameraPermission(false);
            toast({
                variant: 'destructive',
                title: 'Camera Access Denied',
                description: 'Please enable camera permissions in your browser settings.',
            });
        }
    }, [stream, toast]);
    
    useEffect(() => {
        getCameraPermission();
    }, [getCameraPermission]);

    useEffect(() => {
        if (stream && videoRef.current) {
            videoRef.current.srcObject = stream;
        }
    }, [stream]);
    
    const takePhoto = useCallback(() => {
        if (videoRef.current) {
            const canvas = document.createElement('canvas');
            const video = videoRef.current;
            
            const maxWidth = 800; // Max width for the resized image
            const scale = maxWidth / video.videoWidth;
            canvas.width = maxWidth;
            canvas.height = video.videoHeight * scale;

            const context = canvas.getContext('2d');
            if (context) {
                context.drawImage(video, 0, 0, canvas.width, canvas.height);
                // Compress image to JPEG with 80% quality
                const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
                setPhoto(dataUrl);
            }
        }
    }, [videoRef]);

    const clearPhoto = () => {
        setPhoto(null);
    };

    const stopStream = useCallback(() => {
        if (stream) {
            stream.getTracks().forEach(track => track.stop());
            setStream(null);
            if (videoRef.current) {
                videoRef.current.srcObject = null;
            }
        }
    }, [stream]);

    return { videoRef, takePhoto, photo, clearPhoto, hasCameraPermission, stopStream };
}

    
