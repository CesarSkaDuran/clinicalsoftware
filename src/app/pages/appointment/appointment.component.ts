import { Component, OnInit, EventEmitter, ViewChild, ElementRef, AfterViewInit } from '@angular/core';
import { FormGroup, FormControl, Validators } from '@angular/forms';
import { Subject, of } from 'rxjs';
import { map, debounceTime, distinctUntilChanged, flatMap, delay } from 'rxjs/operators';
// import { KeyboardShortcutsComponent, ShortcutInput } from 'ng-keyboard-shortcuts';
import { Router } from '@angular/router';
import * as moment from 'moment';

import icMore from '@iconify/icons-ic/twotone-more-vert';
import icEdit from '@iconify/icons-ic/twotone-edit';
import icRemove from '@iconify/icons-ic/twotone-delete';
import { stagger80ms } from 'src/@vex/animations/stagger.animation';
import { scaleIn400ms } from 'src/@vex/animations/scale-in.animation';
import { fadeInRight400ms } from 'src/@vex/animations/fade-in-right.animation';
import { fadeInUp400ms } from 'src/@vex/animations/fade-in-up.animation';
import { Record } from 'src/app/models/record';
import { MatDialog } from '@angular/material/dialog';
import { ApiService } from 'src/app/core/api/api.service';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MatSort } from '@angular/material/sort';
import { AppointmentModalComponent } from 'src/app/modals/appointmentModal/appointment-modal.component';
import { PageEvent } from '@angular/material/paginator';
import { CalendarOptions, EventApi, FullCalendarComponent } from '@fullcalendar/angular';
import { forkJoin } from 'rxjs';
import { AgendaBlockModalComponent } from './agenda-block-modal.component';
import { SpecialistScheduleModalComponent } from './specialist-schedule-modal.component';

@Component({
  selector: 'app-appointment',
  templateUrl: './appointment.component.html',
  styleUrls: ['./appointment.component.scss'],
  animations: [
    stagger80ms,
    scaleIn400ms,
    fadeInRight400ms,
    fadeInUp400ms
  ]
})
export class AppointmentComponent implements OnInit, AfterViewInit {
  currentEvents: EventApi[] = [];
  rawEvents: any[] = [];

  searchText = '';
  loadingRecords = false;
  blockingMode = false;
  selectedDoctorId: number = null;

  icMore = icMore;
  icEdit = icEdit;
  icRemove = icRemove;
  isClicked = false;

  patientsModalIsOpen = false;

  resultsLength = 0;

  calendarOptions: CalendarOptions = {
    locale: 'es',
    headerToolbar: {
      left: 'prev,next today',
      center: 'title',
      right: 'dayGridMonth,timeGridWeek,timeGridDay'
    },
    contentHeight: 'auto',
    nowIndicator: true,
    slotMinTime: '06:00:00',
    initialView: 'dayGridMonth',
    weekends: true,
    editable: false,
    selectable: true,
    selectMirror: true,
    select: this.calendarSelect.bind(this),
    eventOverlap: false,
    eventTimeFormat: {
      hour12: true,
      hour: 'numeric',
      minute: '2-digit'
    },
    buttonText: {
      today: 'Hoy',
      month: 'Mes',
      week: 'Semana',
      day: 'Día',
      list: 'Lista'
    },
    eventsSet: this.handleEvents.bind(this),
    dateClick: this.dateClick.bind(this),
    eventClick: this.eventClick.bind(this)
  }

  @ViewChild('calendar') calendarComponent: FullCalendarComponent;
  public keyUp = new Subject<any>();
  // shortcuts: ShortcutInput[] = [];
  @ViewChild('search', { static: true }) searchEl: ElementRef;
  sending: boolean;
  doctores: any;
  constructor(
    public dialog: MatDialog,
    private router: Router,
    private apiService: ApiService,
    private _snackBar: MatSnackBar
  ) {
    const codeSearchSubscription = this.keyUp
      .pipe(
        map((event: any) => event.target.value),
        debounceTime(700),
        distinctUntilChanged(),
        flatMap(search => of(search).pipe(delay(400)))
      )
      .subscribe(result => {
        this.loadRecords();
      });
  }

  ngOnInit() {
    this.loadRecords();
    this.drRemision()
  }

  ngAfterViewInit() {
  }

  handleEvents(events: EventApi[]) {
    this.currentEvents = events;
  }

  dateClick(event) {
    if (this.blockingMode) {
      const start = moment(event.date);
      const allDay = event.allDay;
      this.openAgendaBlockModal({
        date: start.format('YYYY-MM-DD'),
        start_time: allDay ? '00:00' : start.format('HH:mm'),
        end_time: allDay ? '23:59' : start.clone().add(30, 'minutes').format('HH:mm'),
        all_day: allDay
      });
      return;
    }

    if (this.isClicked) {
      this.openAppointmentModal({date: event.date});
      this.isClicked = false;
    } else {
      this.isClicked = true;
    }
    setTimeout(() => {
      this.isClicked = false;
    }, 250);
  }

  eventClick(event) {
    if (event.event.extendedProps.agendaBlock) {
      const block = event.event.extendedProps.agendaBlock;
      if (confirm('¿Eliminar este bloqueo de agenda?')) {
        const params = `id: ${block.id}, delete: 1`;
        this.apiService.saveAgendaBlock(params, 'id').subscribe(
          () => this.loadRecords(),
          () => this._snackBar.open('No se pudo eliminar el bloqueo.', null, { duration: 4000 })
        );
      }
      return;
    }

    let match = this.rawEvents.filter((item) => {
      return item.id == event.event.id;
    });

    console.log(match);

    if (match.length > 0) {
      this.openAppointmentModal(match[0]);
    }

  }
  filters = new FormGroup({
    search: new FormControl('', []),
    doctor: new FormControl('', []),
    date2: new FormControl('', []),

  });

  searchKeyUp($event: KeyboardEvent): void {
    // console.log($event);
    if ($event.code === 'KeyN' && $event.shiftKey) {
      this.filters.controls.search.setValue('');
      return;
    }

    this.keyUp.next($event);
  }
  remisiones: any[] = [];
  drRemision() {
    this.sending = true;
    const queryParams = `status: 1,`;
    const queryProps = 'id, nombre, direccion, especializacion, telefono, direccion';

    this.apiService.getDrRemision(queryParams, queryProps).subscribe(
      (response: any) => {
        this.sending = false;
        this.remisiones = response.data.getDrRemision;
        this.loadRecords();
        console.log('remision', this.remisiones)
        this._snackBar.open('Listado de Medicos Cargados', null, {
          duration: 4000
        });

      },
      (error: any) => {
        this.sending = false;
        this._snackBar.open('Error.', null, {
          duration: 4000
        });

        console.log(error);
      }
    );
  }

  setValorSeleccionado(index) {
    this.selectedDoctorId = index ? Number(index.id) : null;
    this.doctores = index ? index.nombre : ' ';
    this.filters.controls.search.setValue(this.doctores);

  }

  loadRecords() {
    this.loadingRecords = true;
    const searchText = this.filters.value.search !== '' ? `search: "${this.filters.value.search}",` : `search: " ",`;
    const queryParams = `${searchText}`;
    const queryProps =
      'id, name, doctorRemision{id, nombre, especializacion}, company, value, date, time, end_time, phone_confirmation, email_confirmation, reason, payment_type, status, doctor{name}, patient{identification, name, phone, records{id,identification, patient{id, name, identification, civil_status, position, birth_date, address, phone, company, profile_url, partner_name, partner_profession, chat_id}, details{id, motive}, conclusion{id, diagnosis}, created_at}}';

    const blockParams = this.selectedDoctorId ? `remision_id: ${this.selectedDoctorId}` : '';
    const blockProps = 'id, remision_id, date, start_time, end_time, reason';
    forkJoin([
      this.apiService.getAppointments(queryParams, queryProps),
      this.apiService.getAgendaBlocks(blockParams, blockProps)
    ]).subscribe(
      (responses: any[]) => {
        const appointments = responses[0].data.appointments;
        const blocks = responses[1].data.agendaBlocks;
        const responseData = appointments.map((appointment) => {
          return {
            id: appointment.id,
            date: moment(appointment.date + ' ' + appointment.time).format('YYYY-MM-DDTHH:mm'),
            end: appointment.end_time != null ? moment(appointment.date + ' ' + appointment.end_time).format('YYYY-MM-DDTHH:mm') : null,
            title: appointment.name,
            value: appointment.value,
            status: appointment.status,
            backgroundColor: this.statusColor(appointment.status),
            eventDisplay: 'block'
          };
        });

        const blockEvents = blocks.map(block => {
          const doctor = this.remisiones.find(item => Number(item.id) === Number(block.remision_id));
          return {
            id: `block-${block.id}`,
            title: `BLOQUEADO${doctor ? ' · ' + doctor.nombre : ''}${block.reason ? ' · ' + block.reason : ''}`,
            start: moment(`${block.date} ${block.start_time}`).format('YYYY-MM-DDTHH:mm'),
            end: moment(`${block.date} ${block.end_time}`).format('YYYY-MM-DDTHH:mm'),
            backgroundColor: '#616161',
            borderColor: '#424242',
            eventDisplay: 'block',
            agendaBlock: block
          };
        });

        const events = responseData.concat(blockEvents);
        this.rawEvents = appointments;
        this.currentEvents = events as any;
        this.calendarOptions.events = events;
        this.loadingRecords = false;
      },
      error => {
        this.loadingRecords = false;
        this._snackBar.open('Error.', null, {
          duration: 4000
        });
        console.log(error);
      }
    );
  }

  calendarSelect(selection: any) {
    if (!this.blockingMode) {
      return;
    }

    const date = moment(selection.start);
    const end = moment(selection.end);
    if (selection.allDay) {
      end.subtract(1, 'day');
    }

    if (!date.isSame(end, 'day')) {
      this._snackBar.open('Selecciona un rango dentro de un solo día.', null, { duration: 4000 });
      this.calendarComponent.getApi().unselect();
      return;
    }

    this.openAgendaBlockModal({
      date: date.format('YYYY-MM-DD'),
      start_time: selection.allDay ? '00:00' : date.format('HH:mm'),
      end_time: selection.allDay ? '23:59' : moment(selection.end).format('HH:mm'),
      all_day: selection.allDay
    });
    this.calendarComponent.getApi().unselect();
  }

  startBlocking() {
    if (!this.selectedDoctorId) {
      this._snackBar.open('Selecciona primero el doctor que deseas bloquear.', null, { duration: 4000 });
      return;
    }
    this.blockingMode = true;
    this._snackBar.open('Selecciona o arrastra sobre el horario que deseas bloquear.', null, { duration: 4000 });
  }

  openAgendaBlockModal(selection: any) {
    this.blockingMode = false;
    const dialogRef = this.dialog.open(AgendaBlockModalComponent, {
      width: '520px',
      data: {
        ...selection,
        remisionId: this.selectedDoctorId,
        doctors: this.remisiones
      }
    });

    dialogRef.afterClosed().subscribe(result => {
      if (result) {
        this.loadRecords();
      }
    });
  }

  openSpecialistScheduleModal() {
    const dialogRef = this.dialog.open(SpecialistScheduleModalComponent, {
      width: '760px',
      maxHeight: '90vh',
      data: {
        doctors: this.remisiones,
        selectedDoctorId: this.selectedDoctorId
      }
    });

    dialogRef.afterClosed().subscribe(result => {
      if (result) {
        this.loadRecords();
      }
    });
  }

  openAppointmentModal(appointment: any = null) {
    const dialogRef = this.dialog.open(AppointmentModalComponent, {
      width: '680px',
      height: '520px',
      maxHeight: '850px',
      data: {
        appointment,
        remisionId: this.selectedDoctorId
      }
    });

    dialogRef.afterClosed().subscribe((result: any) => {
      if (!result) return;

      this.loadRecords();
    });
  }

  changeDateTimeFormat(date: string) {
    return moment(date).format('DD/MM/YYYY');
  }

  replaceSpace(str: string) {
    return str.replace(/<br>/g, '\n');
  }

  statusColor(status: number) {
    switch (status) {
      case 1:
        return '#1562c7';
      case 2:
        return '#e48a04';
      case 3:
        return '#1bdd1b';
      case 4:
        return '#c41515';
      default:
        break;
    }
  }

  delete(appointment: any) {

    const r = confirm('¿Eliminar Ingreso?');
    if (r === true) {
      this.loadingRecords = true;

      const id = appointment ? `id: ${appointment.id},` : '';
      const queryParams = `${id} delete: 1`;
      const queryProps = 'id, name, company, date, value, time';

      this.apiService.saveAppointment(queryParams, queryProps).subscribe(
        (response: any) => {
          this.loadingRecords = false;

          this.loadRecords();

          this._snackBar.open('Eliminado', null, {
            duration: 4000
          });
        },
        error => {
          this.loadingRecords = false;
          this._snackBar.open('Error.', null, {
            duration: 4000
          });

          console.log(error);
        }
      );
    }
  }
}
