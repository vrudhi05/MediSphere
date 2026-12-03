package com.rainbowHospitals.service;

import org.springframework.stereotype.Service;

import com.rainbowHospitals.dto.AppointmentRequestDto;
import com.rainbowHospitals.dto.AppointmentResponseDto;
import java.util.List;
@Service
public interface AppointmentService {

	AppointmentResponseDto bookAppointment(AppointmentRequestDto appointmentRequestDto);

	List<AppointmentResponseDto> getAllAppointments();
	List<AppointmentResponseDto> getAppointmentsByDoctor(String doctorId);
	List<AppointmentResponseDto> getAppointmentsByPatient(String patientId);
	AppointmentResponseDto cancelAppointment(Long appointmentId);

}
