#include "AtBatPawn.h"
#include "Camera/CameraComponent.h"
#include "Components/StaticMeshComponent.h"
#include "GameFramework/SpringArmComponent.h"
#include "Engine/StaticMesh.h"
#include "Engine/World.h"
#include "Components/InputComponent.h"
#include "Engine/Engine.h"

AAtBatPawn::AAtBatPawn()
{
    PrimaryActorTick.bCanEverTick = true;
    AutoPossessPlayer = EAutoReceiveInput::Player0;

    SceneRoot = CreateDefaultSubobject<USceneComponent>(TEXT("SceneRoot"));
    SetRootComponent(SceneRoot);

    CameraBoom = CreateDefaultSubobject<USpringArmComponent>(TEXT("CameraBoom"));
    CameraBoom->SetupAttachment(SceneRoot);
    CameraBoom->TargetArmLength = 0.0f;
    CameraBoom->bUsePawnControlRotation = false;
    CameraBoom->SetRelativeLocation(FVector(-900.0f, 650.0f, 250.0f));

    PlateCamera = CreateDefaultSubobject<UCameraComponent>(TEXT("PlateCamera"));
    PlateCamera->SetupAttachment(CameraBoom);
    PlateCamera->SetFieldOfView(48.0f);
    PlateCamera->SetRelativeLocation(FVector::ZeroVector);
    PlateCamera->SetRelativeRotation(FVector(900.0f, -650.0f, -170.0f).Rotation());

    ConstructorHelpers::FObjectFinder<UStaticMesh> Cube(TEXT("/Engine/BasicShapes/Cube.Cube"));
    ConstructorHelpers::FObjectFinder<UStaticMesh> Sphere(TEXT("/Engine/BasicShapes/Sphere.Sphere"));

    AddBlock(TEXT("Field"), FVector(0.0f, 0.0f, -35.0f), FVector(90.0f, 90.0f, 2.0f), TEXT(""));
    AddBlock(TEXT("Infield"), FVector(0.0f, 0.0f, 8.0f), FVector(34.0f, 34.0f, 1.0f), TEXT(""));
    AddBlock(TEXT("Mound"), FVector(0.0f, -540.0f, 0.0f), FVector(8.0f, 8.0f, 1.0f), TEXT(""));
    AddBlock(TEXT("Grandstand"), FVector(0.0f, -1500.0f, 350.0f), FVector(90.0f, 18.0f, 18.0f), TEXT(""));
    AddBlock(TEXT("LowerWall"), FVector(0.0f, -1150.0f, 80.0f), FVector(90.0f, 2.0f, 8.0f), TEXT(""));

    // Oversized foreground batter on the third-base camera side, matching the
    // low, close plate view of the supplied reference.
    UStaticMeshComponent* Batter = AddBlock(TEXT("Batter"), FVector(-380.0f, 170.0f, 125.0f), FVector(42.0f, 42.0f, 155.0f), TEXT(""));
    UStaticMeshComponent* Bat = AddBlock(TEXT("Bat"), FVector(-470.0f, 140.0f, 330.0f), FVector(4.0f, 4.0f, 80.0f), TEXT(""));
    Bat->SetRelativeRotation(FRotator(0.0f, 0.0f, 35.0f));
    UStaticMeshComponent* Catcher = AddBlock(TEXT("Catcher"), FVector(120.0f, 120.0f, 70.0f), FVector(18.0f, 18.0f, 55.0f), TEXT(""));

    Baseball = NewObject<UStaticMeshComponent>(this);
    if (Baseball)
    {
        Baseball->RegisterComponent();
        Baseball->AttachToComponent(SceneRoot, FAttachmentTransformRules::KeepRelativeTransform);
        if (Sphere.Succeeded()) Baseball->SetStaticMesh(Sphere.Object);
        Baseball->SetRelativeScale3D(FVector(.12f));
        Baseball->SetHiddenInGame(true);
    }

    PitchTarget = FVector2D(FMath::RandRange(-55.0f, 55.0f), FMath::RandRange(-45.0f, 45.0f));
    PciPosition = FVector2D::ZeroVector;
}

UStaticMeshComponent* AAtBatPawn::AddBlock(FName Name, FVector Location, FVector Scale, FName)
{
    UStaticMeshComponent* Block = NewObject<UStaticMeshComponent>(this, Name);
    Block->RegisterComponent();
    Block->AttachToComponent(SceneRoot, FAttachmentTransformRules::KeepRelativeTransform);

    ConstructorHelpers::FObjectFinder<UStaticMesh> Cube(TEXT("/Engine/BasicShapes/Cube.Cube"));
    if (Cube.Succeeded()) Block->SetStaticMesh(Cube.Object);
    Block->SetRelativeLocation(Location);
    Block->SetRelativeScale3D(Scale);
    return Block;
}

void AAtBatPawn::SetupPlayerInputComponent(UInputComponent* PlayerInputComponent)
{
    Super::SetupPlayerInputComponent(PlayerInputComponent);
    PlayerInputComponent->BindAction("Swing", IE_Pressed, this, &AAtBatPawn::Swing);
    PlayerInputComponent->BindAxis("PciX", this, &AAtBatPawn::AddPciX);
    PlayerInputComponent->BindAxis("PciY", this, &AAtBatPawn::AddPciY);
}

void AAtBatPawn::AddPciX(float Amount)
{
    PciPosition.X = FMath::Clamp(PciPosition.X + Amount * 0.8f, -110.0f, 110.0f);
}

void AAtBatPawn::AddPciY(float Amount)
{
    PciPosition.Y = FMath::Clamp(PciPosition.Y + Amount * 0.8f, -90.0f, 90.0f);
}

void AAtBatPawn::StartPitch()
{
    if (bPitchActive) return;
    bPitchActive = true;
    PitchStart = GetWorld()->GetTimeSeconds();
    PitchDuration = FMath::RandRange(1.35f, 1.65f);
    PitchTarget = FVector2D(FMath::RandRange(-55.0f, 55.0f), FMath::RandRange(-45.0f, 45.0f));
    Baseball->SetHiddenInGame(false);
}

void AAtBatPawn::ResolvePitchAtPlate()
{
    const bool bInZone = FMath::Abs(PitchTarget.X) < 58.0f && FMath::Abs(PitchTarget.Y) < 48.0f;
    if (GEngine)
    {
        GEngine->AddOnScreenDebugMessage(-1, 1.5f, bInZone ? FColor::Red : FColor::White,
            bInZone ? TEXT("STRIKE") : TEXT("BALL"));
    }
}

void AAtBatPawn::Swing()
{
    if (!bPitchActive)
    {
        StartPitch();
        return;
    }

    const float Progress = (GetWorld()->GetTimeSeconds() - PitchStart) / PitchDuration;
    bPitchActive = false;
    Baseball->SetHiddenInGame(true);

    const float Distance = (PciPosition - PitchTarget).Size();
    const bool bGoodTiming = Progress > 0.78f && Progress < 1.08f;
    if (GEngine)
    {
        if (bGoodTiming && Distance < 48.0f)
            GEngine->AddOnScreenDebugMessage(-1, 1.8f, FColor::Yellow, TEXT("PERFECT PERFECT"));
        else if (bGoodTiming)
            GEngine->AddOnScreenDebugMessage(-1, 1.8f, FColor::White, TEXT("FOUL / OFF THE EDGE"));
        else
            GEngine->AddOnScreenDebugMessage(-1, 1.5f, FColor::Orange, Progress < 0.78f ? TEXT("EARLY") : TEXT("LATE"));
    }
}

void AAtBatPawn::Tick(float DeltaSeconds)
{
    Super::Tick(DeltaSeconds);

    if (bPitchActive)
    {
        const float Progress = FMath::Clamp((GetWorld()->GetTimeSeconds() - PitchStart) / PitchDuration, 0.0f, 1.0f);
        const FVector Start(0.0f, -610.0f, 185.0f);
        const FVector End(PitchTarget.X, 0.0f, 150.0f + PitchTarget.Y);
        Baseball->SetWorldLocation(FMath::Lerp(Start, End, FMath::Pow(Progress, 1.12f)));

        if (Progress >= 1.0f)
        {
            ResolvePitchAtPlate();
            bPitchActive = false;
            Baseball->SetHiddenInGame(true);
            FTimerHandle RetryTimer;
            GetWorldTimerManager().SetTimer(RetryTimer, this, &AAtBatPawn::StartPitch, 1.1f, false);
        }
    }
}
