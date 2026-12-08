from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('rooms', '0005_alter_hotel_name'),
    ]

    operations = [
        migrations.AddField(
            model_name='room',
            name='half_day_price',
            field=models.DecimalField(
                blank=True, decimal_places=2, max_digits=10, null=True),
        ),
        migrations.AddField(
            model_name='room',
            name='short_rest_price',
            field=models.DecimalField(
                blank=True, decimal_places=2, max_digits=10, null=True),
        ),
        migrations.AddField(
            model_name='room',
            name='is_active',
            field=models.BooleanField(default=True),
        ),
        migrations.AlterField(
            model_name='room',
            name='room_type',
            field=models.CharField(
                choices=[
                    ('STANDARD', 'Standard Room'),
                    ('DELUXE', 'Deluxe Room'),
                    ('EXECUTIVE', 'Executive Room'),
                    ('SUITE', 'Suite'),
                    ('STUDIO', 'Studio'),
                ],
                default='STANDARD',
                max_length=20,
            ),
        ),
    ]
