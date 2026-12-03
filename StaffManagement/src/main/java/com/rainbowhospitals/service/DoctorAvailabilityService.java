package com.rainbowhospitals.service;

import java.time.LocalDate;
import java.util.List;

import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;

@Service
public interface DoctorAvailabilityService {

	ResponseEntity<String> markDoctorAvailable(String staffId, List<LocalDate> dates);

}
