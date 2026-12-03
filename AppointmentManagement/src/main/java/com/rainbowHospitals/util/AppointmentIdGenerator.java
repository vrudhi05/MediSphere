package com.rainbowHospitals.util;

import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;

import org.springframework.stereotype.Component;

@Component
public class AppointmentIdGenerator {

	public Long generateNextAppointmentId() {

		LocalDateTime currentDateTime = LocalDateTime.now();

		DateTimeFormatter dateTimeFormatter =
				DateTimeFormatter.ofPattern("MMddyyyyHHmmss");

		String formattedCurrentDateTime =
				currentDateTime.format(dateTimeFormatter);

		String appointmentId =
				formattedCurrentDateTime + "00001";

		return Long.parseLong(appointmentId);
	}
}