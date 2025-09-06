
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
        // Reset state before asking for permission
        setHasCameraPermission(null);

        if (stream) return;

        try {
            const mediaStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } });
            setStream(mediaStream);
            setHasCameraPermission(true);
            if (videoRef.current) {
                videoRef.current.srcObject = mediaStream;
            }
        } catch (error) {
            console.error('Error accessing camera:', error);
            setHasCameraPermission(false);
            // The doctor page will show a specific alert. A toast is a bit redundant.
            // toast({
            //     variant: 'destructive',
            //     title: 'Camera Access Denied',
            //     description: 'Please enable camera permissions in your browser settings.',
            // });
        }
    }, [stream]);
    
    useEffect(() => {
        if (stream && videoRef.current) {
            videoRef.current.srcObject = stream;
        }
    }, [stream]);
    
    const takePhoto = useCallback(() => {
        if (videoRef.current) {
            const canvas = document.createElement('canvas');
            const video = videoRef.current;
            
            const maxWidth = 800;
            const scale = maxWidth / video.videoWidth;
            canvas.width = maxWidth;
            canvas.height = video.videoHeight * scale;

            const context = canvas.getContext('2d');
            if (context) {
                context.drawImage(video, 0, 0, canvas.width, canvas.height);
                const dataUrl = canvas.toDataURL('image/jpeg', 0.7);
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
        }
        setStream(null);
        if (videoRef.current) {
            videoRef.current.srcObject = null;
        }
        setHasCameraPermission(null);
    }, [stream]);

    return { videoRef, takePhoto, photo, clearPhoto, hasCameraPermission, stopStream, getCameraPermission };
}
